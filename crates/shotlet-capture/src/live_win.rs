use image::RgbaImage;
use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use windows::core::{factory, Interface, HRESULT};
use windows::Foundation::TypedEventHandler;
use windows::Graphics::Capture::{
    Direct3D11CaptureFramePool, GraphicsCaptureItem, GraphicsCaptureSession,
};
use windows::Graphics::DirectX::Direct3D11::IDirect3DDevice;
use windows::Graphics::DirectX::DirectXPixelFormat;
use windows::Graphics::SizeInt32;
use windows::Win32::Foundation::{HWND, POINT, RPC_E_CHANGED_MODE};
use windows::Win32::Graphics::Direct3D::{
    D3D_DRIVER_TYPE_HARDWARE, D3D_DRIVER_TYPE_WARP, D3D_FEATURE_LEVEL_11_0,
};
use windows::Win32::Graphics::Direct3D11::{
    D3D11CreateDevice, ID3D11Device, ID3D11DeviceContext, ID3D11Texture2D, D3D11_BOX,
    D3D11_CPU_ACCESS_READ, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_MAPPED_SUBRESOURCE,
    D3D11_MAP_READ, D3D11_SDK_VERSION, D3D11_TEXTURE2D_DESC, D3D11_USAGE_STAGING,
};
use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC};
use windows::Win32::Graphics::Dxgi::IDXGIDevice;
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::System::WinRT::Direct3D11::{
    CreateDirect3D11DeviceFromDXGIDevice, IDirect3DDxgiInterfaceAccess,
};
use windows::Win32::System::WinRT::Graphics::Capture::IGraphicsCaptureItemInterop;
use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};
use windows::Win32::UI::WindowsAndMessaging::{IsIconic, IsWindow};

use super::{
    bgra_pitch_to_rgba, clamp_crop, LiveControls, LiveCrop, LiveEvent, LiveStatus, LiveTarget,
};

#[derive(Clone, Copy)]
enum CropSpec {
    WindowFull,
    WindowSub(LiveCrop),
    Region { x: i32, y: i32, width: u32, height: u32 },
}

struct Processor {
    device: ID3D11Device,
    context: ID3D11DeviceContext,
    winrt_device: IDirect3DDevice,
    pool_size: SizeInt32,
    staging: Option<ID3D11Texture2D>,
    staging_size: (u32, u32),
    last_emit: Option<Instant>,
    crop: CropSpec,
}

// SAFETY: WinRT is initialized in MTA (`RO_INIT_MULTITHREADED`) and `Processor`
// is exclusively accessed while holding the surrounding `Mutex`.
struct SendProcessor(Processor);
unsafe impl Send for SendProcessor {}

pub fn start(
    target: LiveTarget,
    controls: Arc<LiveControls>,
    on_event: Arc<dyn Fn(LiveEvent) + Send + Sync>,
) -> Result<JoinHandle<()>, String> {
    let (ready_tx, ready_rx) = mpsc::sync_channel::<Result<(), String>>(1);
    let thread = thread::Builder::new()
        .name("shotlet-live-wgc".into())
        .spawn(move || run_worker(target, controls, on_event, ready_tx))
        .map_err(|error| error.to_string())?;

    match ready_rx.recv() {
        Ok(Ok(())) => Ok(thread),
        Ok(Err(error)) => Err(error),
        Err(_) => Err("实时采集线程启动失败".into()),
    }
}

fn init_winrt() -> Result<(), String> {
    let hr = unsafe { RoInitialize(RO_INIT_MULTITHREADED) };
    match hr {
        Ok(()) => Ok(()),
        Err(error) if error.code() == HRESULT(RPC_E_CHANGED_MODE.0) => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

fn create_d3d_device() -> Result<(ID3D11Device, ID3D11DeviceContext), String> {
    let levels = [D3D_FEATURE_LEVEL_11_0];
    let flags = D3D11_CREATE_DEVICE_BGRA_SUPPORT;
    for driver in [D3D_DRIVER_TYPE_HARDWARE, D3D_DRIVER_TYPE_WARP] {
        let mut device = None;
        let mut context = None;
        let res = unsafe {
            D3D11CreateDevice(
                None,
                driver,
                Default::default(),
                flags,
                Some(&levels),
                D3D11_SDK_VERSION,
                Some(&mut device),
                None,
                Some(&mut context),
            )
        };
        if res.is_ok() {
            if let (Some(device), Some(context)) = (device, context) {
                return Ok((device, context));
            }
        }
    }
    Err("无法初始化 D3D11 采集设备".into())
}

fn create_capture_item(target: &LiveTarget) -> Result<(GraphicsCaptureItem, CropSpec, Option<HWND>), String> {
    let interop = factory::<GraphicsCaptureItem, IGraphicsCaptureItemInterop>()
        .map_err(|error| error.to_string())?;
    match target {
        LiveTarget::Window { id, crop } => {
            if *id == 0 {
                return Err("无效的窗口句柄".into());
            }
            let hwnd = HWND(*id as usize as *mut c_void);
            if !unsafe { IsWindow(Some(hwnd)).as_bool() } {
                return Err("源窗口已关闭".into());
            }
            let item: GraphicsCaptureItem = unsafe { interop.CreateForWindow(hwnd) }
                .map_err(|error| format!("无法采集该窗口：{error}"))?;
            let spec = match *crop {
                Some(sub) => CropSpec::WindowSub(sub),
                None => CropSpec::WindowFull,
            };
            Ok((item, spec, Some(hwnd)))
        }
        LiveTarget::Region { x, y, width, height } => {
            let cx = x.saturating_add(((*width).max(1) as i32) / 2);
            let cy = y.saturating_add(((*height).max(1) as i32) / 2);
            let monitor = unsafe { MonitorFromPoint(POINT { x: cx, y: cy }, MONITOR_DEFAULTTONEAREST) };
            if monitor.is_invalid() {
                return Err("找不到区域所在的显示器".into());
            }
            let mut info = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if !unsafe { GetMonitorInfoW(monitor, &mut info).as_bool() } {
                return Err("无法读取显示器信息".into());
            }
            let local_x = x.saturating_sub(info.rcMonitor.left);
            let local_y = y.saturating_sub(info.rcMonitor.top);
            let item: GraphicsCaptureItem = unsafe { interop.CreateForMonitor(monitor) }
                .map_err(|error| format!("无法采集屏幕区域：{error}"))?;
            Ok((
                item,
                CropSpec::Region {
                    x: local_x,
                    y: local_y,
                    width: (*width).max(1),
                    height: (*height).max(1),
                },
                None,
            ))
        }
    }
}

fn ensure_staging(proc: &mut Processor, width: u32, height: u32) -> Result<ID3D11Texture2D, String> {
    if let Some(tex) = &proc.staging {
        if proc.staging_size == (width, height) {
            return Ok(tex.clone());
        }
    }
    let desc = D3D11_TEXTURE2D_DESC {
        Width: width,
        Height: height,
        MipLevels: 1,
        ArraySize: 1,
        Format: DXGI_FORMAT_B8G8R8A8_UNORM,
        SampleDesc: DXGI_SAMPLE_DESC { Count: 1, Quality: 0 },
        Usage: D3D11_USAGE_STAGING,
        BindFlags: 0,
        CPUAccessFlags: D3D11_CPU_ACCESS_READ.0 as u32,
        MiscFlags: 0,
    };
    let mut staging = None;
    unsafe { proc.device.CreateTexture2D(&desc, None, Some(&mut staging)) }
        .map_err(|error| error.to_string())?;
    let staging = staging.ok_or_else(|| "创建暂存纹理失败".to_string())?;
    proc.staging = Some(staging.clone());
    proc.staging_size = (width, height);
    Ok(staging)
}

fn run_worker(
    target: LiveTarget,
    controls: Arc<LiveControls>,
    on_event: Arc<dyn Fn(LiveEvent) + Send + Sync>,
    ready_tx: mpsc::SyncSender<Result<(), String>>,
) {
    let setup = (|| -> Result<(GraphicsCaptureItem, Direct3D11CaptureFramePool, GraphicsCaptureSession, Option<HWND>, i64, i64), String> {
        init_winrt()?;
        let (device, context) = create_d3d_device()?;
        let dxgi_device: IDXGIDevice = device.cast().map_err(|error| error.to_string())?;
        let inspectable = unsafe { CreateDirect3D11DeviceFromDXGIDevice(&dxgi_device) }
            .map_err(|error| error.to_string())?;
        let winrt_device: IDirect3DDevice = inspectable.cast().map_err(|error| error.to_string())?;

        let (item, crop, hwnd) = create_capture_item(&target)?;
        let item_size = item.Size().map_err(|error| error.to_string())?;
        if item_size.Width <= 0 || item_size.Height <= 0 {
            return Err("目标画面当前尺寸为空".into());
        }

        let pool = Direct3D11CaptureFramePool::CreateFreeThreaded(
            &winrt_device,
            DirectXPixelFormat::B8G8R8A8UIntNormalized,
            2,
            item_size,
        )
        .map_err(|error| error.to_string())?;

        let session = pool
            .CreateCaptureSession(&item)
            .map_err(|error| error.to_string())?;
        let _ = session.SetIsCursorCaptureEnabled(controls.capture_cursor());
        let _ = session.SetIsBorderRequired(false);

        let closed_controls = Arc::clone(&controls);
        let closed_cb = Arc::clone(&on_event);
        let closed_emitted = Arc::new(AtomicBool::new(false));
        let closed_flag = Arc::clone(&closed_emitted);
        let closed_token = item
            .Closed(&TypedEventHandler::<GraphicsCaptureItem, _>::new(move |_, _| {
                if !closed_flag.swap(true, Ordering::AcqRel) {
                    closed_cb(LiveEvent::Status(LiveStatus::Closed));
                }
                closed_controls.request_stop();
                Ok(())
            }))
            .map_err(|error| error.to_string())?;

        let processor = Arc::new(Mutex::new(SendProcessor(Processor {
            device,
            context,
            winrt_device,
            pool_size: item_size,
            staging: None,
            staging_size: (0, 0),
            last_emit: None,
            crop,
        })));
        let frame_controls = Arc::clone(&controls);
        let frame_cb = Arc::clone(&on_event);
        let frame_token = pool
            .FrameArrived(&TypedEventHandler::<Direct3D11CaptureFramePool, _>::new(move |sender, _| {
                let Some(pool) = sender.as_ref() else {
                    return Ok(());
                };
                // Drain every frame from the pool even if paused or throttled so WGC does not stall.
                let Ok(frame) = pool.TryGetNextFrame() else {
                    return Ok(());
                };
                if frame_controls.should_stop() || frame_controls.is_paused() {
                    let _ = frame.Close();
                    return Ok(());
                }

                let Ok(mut guard) = processor.lock() else {
                    let _ = frame.Close();
                    return Ok(());
                };
                let proc = &mut guard.0;

                let now = Instant::now();
                let interval = frame_controls.frame_interval();
                if let Some(prev) = proc.last_emit {
                    if now.duration_since(prev) < interval {
                        let _ = frame.Close();
                        return Ok(());
                    }
                }

                let Ok(content_size) = frame.ContentSize() else {
                    let _ = frame.Close();
                    return Ok(());
                };
                if content_size.Width <= 0 || content_size.Height <= 0 {
                    let _ = frame.Close();
                    return Ok(());
                }

                if matches!(proc.crop, CropSpec::WindowFull | CropSpec::WindowSub(_))
                    && (content_size.Width != proc.pool_size.Width || content_size.Height != proc.pool_size.Height)
                {
                    proc.pool_size = content_size;
                    let _ = pool.Recreate(
                        &proc.winrt_device,
                        DirectXPixelFormat::B8G8R8A8UIntNormalized,
                        2,
                        content_size,
                    );
                }

                let Ok(surface) = frame.Surface() else {
                    let _ = frame.Close();
                    return Ok(());
                };
                let Ok(access) = surface.cast::<IDirect3DDxgiInterfaceAccess>() else {
                    let _ = frame.Close();
                    return Ok(());
                };
                let Ok(src_tex) = (unsafe { access.GetInterface::<ID3D11Texture2D>() }) else {
                    let _ = frame.Close();
                    return Ok(());
                };

                let mut desc = D3D11_TEXTURE2D_DESC::default();
                unsafe { src_tex.GetDesc(&mut desc) };
                let bound_w = (content_size.Width as u32).min(desc.Width);
                let bound_h = (content_size.Height as u32).min(desc.Height);
                let crop_rect = match proc.crop {
                    CropSpec::WindowFull => {
                        if bound_w == 0 || bound_h == 0 {
                            None
                        } else {
                            Some((0, 0, bound_w, bound_h))
                        }
                    }
                    CropSpec::WindowSub(sub) => clamp_crop(sub.x, sub.y, sub.width, sub.height, bound_w, bound_h),
                    CropSpec::Region { x, y, width, height } => clamp_crop(x, y, width, height, bound_w, bound_h),
                };
                let Some((cx, cy, cw, ch)) = crop_rect else {
                    let _ = frame.Close();
                    return Ok(());
                };

                let Ok(staging) = ensure_staging(proc, cw, ch) else {
                    let _ = frame.Close();
                    return Ok(());
                };

                let box_region = D3D11_BOX {
                    left: cx,
                    top: cy,
                    front: 0,
                    right: cx + cw,
                    bottom: cy + ch,
                    back: 1,
                };
                unsafe {
                    proc.context.CopySubresourceRegion(&staging, 0, 0, 0, 0, &src_tex, 0, Some(&box_region));
                }

                let mut mapped = D3D11_MAPPED_SUBRESOURCE::default();
                if unsafe { proc.context.Map(&staging, 0, D3D11_MAP_READ, 0, Some(&mut mapped)) }.is_err() {
                    let _ = frame.Close();
                    return Ok(());
                }

                let pitch = mapped.RowPitch as usize;
                let total = pitch.saturating_mul(ch as usize);
                let rgba = if !mapped.pData.is_null() && total > 0 {
                    let slice = unsafe { std::slice::from_raw_parts(mapped.pData as *const u8, total) };
                    bgra_pitch_to_rgba(slice, pitch, cw as usize, ch as usize)
                } else {
                    Vec::new()
                };
                unsafe { proc.context.Unmap(&staging, 0) };
                let _ = frame.Close();

                if rgba.len() == (cw as usize) * (ch as usize) * 4 {
                    if let Some(image) = RgbaImage::from_raw(cw, ch, rgba) {
                        proc.last_emit = Some(now);
                        drop(guard);
                        frame_cb(LiveEvent::Frame(Arc::new(image)));
                    }
                }
                Ok(())
            }))
            .map_err(|error| error.to_string())?;

        session.StartCapture().map_err(|error| error.to_string())?;
        Ok((item, pool, session, hwnd, closed_token, frame_token))
    })();

    let (item, pool, session, hwnd, closed_token, frame_token) = match setup {
        Ok(parts) => {
            let _ = ready_tx.send(Ok(()));
            parts
        }
        Err(error) => {
            let _ = ready_tx.send(Err(error));
            return;
        }
    };

    let mut was_minimized = hwnd.is_some_and(|handle| unsafe { IsIconic(handle).as_bool() });
    if was_minimized {
        on_event(LiveEvent::Status(LiveStatus::Minimized));
    }

    while !controls.should_stop() {
        thread::sleep(Duration::from_millis(200));
        if let Some(handle) = hwnd {
            if !unsafe { IsWindow(Some(handle)).as_bool() } {
                on_event(LiveEvent::Status(LiveStatus::Closed));
                controls.request_stop();
                break;
            }
            let minimized = unsafe { IsIconic(handle).as_bool() };
            if minimized != was_minimized {
                was_minimized = minimized;
                on_event(LiveEvent::Status(if minimized {
                    LiveStatus::Minimized
                } else {
                    LiveStatus::Live
                }));
            }
        }
    }

    let _ = pool.RemoveFrameArrived(frame_token);
    let _ = item.RemoveClosed(closed_token);
    let _ = session.Close();
    let _ = pool.Close();
}
