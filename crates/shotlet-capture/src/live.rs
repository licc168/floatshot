use image::RgbaImage;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::Duration;

pub use shotlet_types::{LivePinInfo, LivePinStatus};

#[cfg(windows)]
#[path = "live_win.rs"]
mod backend;
#[cfg(not(windows))]
#[path = "live_poll.rs"]
mod backend;

pub const ALLOWED_FPS: [u32; 6] = [1, 5, 10, 15, 30, 60];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LiveCrop {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Debug)]
pub enum LiveTarget {
    Window { id: u64, crop: Option<LiveCrop> },
    Region { x: i32, y: i32, width: u32, height: u32 },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LiveStatus {
    Live,
    Minimized,
    Closed,
}

#[derive(Clone)]
pub enum LiveEvent {
    Frame(Arc<RgbaImage>),
    Status(LiveStatus),
}

pub fn clamp_fps(fps: u32) -> u32 {
    if fps == 0 {
        return 15;
    }
    *ALLOWED_FPS
        .iter()
        .min_by_key(|&&candidate| candidate.abs_diff(fps))
        .unwrap_or(&15)
}

pub struct LiveControls {
    fps: AtomicU32,
    paused: AtomicBool,
    stop: AtomicBool,
    cursor: AtomicBool,
}

impl LiveControls {
    pub fn new(fps: u32) -> Self {
        Self::with_cursor(fps, false)
    }

    pub fn with_cursor(fps: u32, cursor: bool) -> Self {
        Self {
            fps: AtomicU32::new(clamp_fps(fps)),
            paused: AtomicBool::new(false),
            stop: AtomicBool::new(false),
            cursor: AtomicBool::new(cursor),
        }
    }

    pub fn capture_cursor(&self) -> bool {
        self.cursor.load(Ordering::Relaxed)
    }

    pub fn fps(&self) -> u32 {
        self.fps.load(Ordering::Relaxed)
    }

    pub fn set_fps(&self, fps: u32) -> u32 {
        let clamped = clamp_fps(fps);
        self.fps.store(clamped, Ordering::Relaxed);
        clamped
    }

    pub fn is_paused(&self) -> bool {
        self.paused.load(Ordering::Acquire)
    }

    pub fn set_paused(&self, paused: bool) {
        self.paused.store(paused, Ordering::Release);
    }

    pub fn request_stop(&self) {
        self.stop.store(true, Ordering::Release);
    }

    pub fn should_stop(&self) -> bool {
        self.stop.load(Ordering::Acquire)
    }

    pub fn frame_interval(&self) -> Duration {
        let fps = self.fps().max(1);
        Duration::from_nanos(1_000_000_000 / u64::from(fps))
    }
}

pub struct LiveStream {
    controls: Arc<LiveControls>,
    thread: Option<JoinHandle<()>>,
}

impl LiveStream {
    pub fn controls(&self) -> Arc<LiveControls> {
        Arc::clone(&self.controls)
    }

    pub fn stop(&mut self) {
        self.controls.request_stop();
        // Detach rather than blocking the UI thread if a backend wait is mid-tick.
        self.thread.take();
    }
}

impl Drop for LiveStream {
    fn drop(&mut self) {
        self.stop();
    }
}

pub fn start(
    target: LiveTarget,
    fps: u32,
    on_event: Arc<dyn Fn(LiveEvent) + Send + Sync>,
) -> Result<LiveStream, String> {
    start_with_cursor(target, fps, false, on_event)
}

pub fn start_with_cursor(
    target: LiveTarget,
    fps: u32,
    cursor: bool,
    on_event: Arc<dyn Fn(LiveEvent) + Send + Sync>,
) -> Result<LiveStream, String> {
    let controls = Arc::new(LiveControls::with_cursor(fps, cursor));
    let thread = backend::start(target, Arc::clone(&controls), on_event)?;
    Ok(LiveStream {
        controls,
        thread: Some(thread),
    })
}

/// Clamp a crop rectangle against a backing texture of `(tex_w, tex_h)`.
pub fn clamp_crop(x: i32, y: i32, w: u32, h: u32, tex_w: u32, tex_h: u32) -> Option<(u32, u32, u32, u32)> {
    if tex_w == 0 || tex_h == 0 || w == 0 || h == 0 {
        return None;
    }
    let x0 = x.clamp(0, tex_w as i32) as u32;
    let y0 = y.clamp(0, tex_h as i32) as u32;
    let x1 = x.saturating_add(w as i32).clamp(0, tex_w as i32) as u32;
    let y1 = y.saturating_add(h as i32).clamp(0, tex_h as i32) as u32;
    if x1 <= x0 || y1 <= y0 {
        return None;
    }
    Some((x0, y0, x1 - x0, y1 - y0))
}

/// Convert a pitched BGRA8 D3D11 staging buffer into tight RGBA8 pixels.
pub fn bgra_pitch_to_rgba(src: &[u8], pitch: usize, width: usize, height: usize) -> Vec<u8> {
    let row_bytes = width.saturating_mul(4);
    let mut out = vec![0u8; row_bytes.saturating_mul(height)];
    if width == 0 || height == 0 || pitch < row_bytes {
        return out;
    }
    for row in 0..height {
        let src_start = row * pitch;
        if src_start + row_bytes > src.len() {
            break;
        }
        let src_row = &src[src_start..src_start + row_bytes];
        let dst_row = &mut out[row * row_bytes..(row + 1) * row_bytes];
        for (s, d) in src_row.chunks_exact(4).zip(dst_row.chunks_exact_mut(4)) {
            d[0] = s[2];
            d[1] = s[1];
            d[2] = s[0];
            d[3] = 255;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::{bgra_pitch_to_rgba, clamp_crop, clamp_fps};

    #[test]
    fn clamp_fps_snaps_to_supported_steps() {
        assert_eq!(clamp_fps(0), 15);
        assert_eq!(clamp_fps(1), 1);
        assert_eq!(clamp_fps(4), 5);
        assert_eq!(clamp_fps(15), 15);
        assert_eq!(clamp_fps(28), 30);
        assert_eq!(clamp_fps(120), 60);
    }

    #[test]
    fn clamp_crop_handles_bounds_and_offsets() {
        assert_eq!(clamp_crop(-10, 5, 50, 40, 100, 100), Some((0, 5, 40, 40)));
        assert_eq!(clamp_crop(80, 90, 50, 50, 100, 100), Some((80, 90, 20, 10)));
        assert_eq!(clamp_crop(120, 0, 10, 10, 100, 100), None);
        assert_eq!(clamp_crop(0, 0, 0, 10, 100, 100), None);
    }

    #[test]
    fn bgra_pitch_to_rgba_swaps_channels_and_skips_stride_padding() {
        // 2x2 image with pitch = 12 (4 bytes padding per row)
        let src = [
            10, 20, 30, 0, 40, 50, 60, 128, 99, 99, 99, 99,
            70, 80, 90, 200, 1, 2, 3, 255, 88, 88, 88, 88,
        ];
        let rgba = bgra_pitch_to_rgba(&src, 12, 2, 2);
        assert_eq!(
            rgba,
            vec![
                30, 20, 10, 255, 60, 50, 40, 255,
                90, 80, 70, 255, 3, 2, 1, 255,
            ]
        );
    }
}
