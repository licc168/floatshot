use shotlet_types::WindowInfo;

pub fn list_windows(origin_x: i32, origin_y: i32, desktop_w: i32, desktop_h: i32) -> Vec<WindowInfo> {
    #[cfg(windows)]
    {
        return list_windows_win(origin_x, origin_y, desktop_w, desktop_h);
    }
    #[cfg(target_os = "macos")]
    {
        let _ = (desktop_w, desktop_h);
        return list_windows_macos(origin_x, origin_y);
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = (desktop_w, desktop_h);
        list_windows_xcap(origin_x, origin_y)
    }
}

pub fn list_open_windows() -> Vec<WindowInfo> {
    #[cfg(target_os = "macos")]
    {
        return list_open_windows_macos();
    }
    #[cfg(not(target_os = "macos"))]
    {
        list_windows(0, 0, i32::MAX / 2, i32::MAX / 2)
    }
}

#[cfg(target_os = "macos")]
fn format_window_title(owner: &str, name: &str) -> String {
    let owner = owner.trim();
    let name = name.trim();
    if owner.is_empty() || name.contains(owner) {
        name.to_string()
    } else {
        format!("{owner} · {name}")
    }
}

#[cfg(target_os = "macos")]
fn list_windows_macos(origin_x: i32, origin_y: i32) -> Vec<WindowInfo> {
    collect_macos_windows(origin_x, origin_y, true, 40, false)
}

#[cfg(target_os = "macos")]
fn list_open_windows_macos() -> Vec<WindowInfo> {
    collect_macos_windows(0, 0, false, 80, true)
}

#[cfg(target_os = "macos")]
fn collect_macos_windows(
    origin_x: i32,
    origin_y: i32,
    onscreen_only: bool,
    min_side: i32,
    verify_backing: bool,
) -> Vec<WindowInfo> {
    use std::ffi::c_void;

    #[repr(C)]
    #[derive(Default)]
    struct CgPoint {
        x: f64,
        y: f64,
    }

    #[repr(C)]
    #[derive(Default)]
    struct CgSize {
        width: f64,
        height: f64,
    }

    #[repr(C)]
    #[derive(Default)]
    struct CgRect {
        origin: CgPoint,
        size: CgSize,
    }

    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGWindowListCopyWindowInfo(option: u32, relative_to_window: u32) -> *const c_void;
        fn CGRectMakeWithDictionaryRepresentation(dict: *const c_void, rect: *mut CgRect) -> bool;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        fn CFRelease(cf: *const c_void);
        fn CFArrayGetCount(the_array: *const c_void) -> isize;
        fn CFArrayGetValueAtIndex(the_array: *const c_void, idx: isize) -> *const c_void;
        fn CFDictionaryGetValue(the_dict: *const c_void, key: *const c_void) -> *const c_void;
        fn CFNumberGetValue(number: *const c_void, the_type: isize, value_ptr: *mut c_void) -> bool;
        fn CFStringCreateWithBytes(
            alloc: *const c_void,
            bytes: *const u8,
            num_bytes: isize,
            encoding: u32,
            is_external_representation: bool,
        ) -> *const c_void;
        fn CFStringGetLength(the_string: *const c_void) -> isize;
        fn CFStringGetCString(
            the_string: *const c_void,
            buffer: *mut u8,
            buffer_size: isize,
            encoding: u32,
        ) -> bool;
    }

    struct CfPtr(*const c_void);
    impl Drop for CfPtr {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe { CFRelease(self.0) };
            }
        }
    }

    const K_CG_WINDOW_LIST_OPTION_ON_SCREEN_ONLY: u32 = 1 << 0;
    const K_CG_WINDOW_LIST_EXCLUDE_DESKTOP_ELEMENTS: u32 = 1 << 4;
    const K_CF_STRING_ENCODING_UTF8: u32 = 0x0800_0100;
    const K_CF_NUMBER_SINT64_TYPE: isize = 4;
    const K_CF_NUMBER_FLOAT64_TYPE: isize = 6;

    fn cf_key(bytes: &[u8]) -> CfPtr {
        CfPtr(unsafe {
            CFStringCreateWithBytes(
                std::ptr::null(),
                bytes.as_ptr(),
                bytes.len() as isize,
                K_CF_STRING_ENCODING_UTF8,
                false,
            )
        })
    }

    fn dict_i64(dict: *const c_void, key: *const c_void) -> Option<i64> {
        let val = unsafe { CFDictionaryGetValue(dict, key) };
        if val.is_null() {
            return None;
        }
        let mut out: i64 = 0;
        if unsafe { CFNumberGetValue(val, K_CF_NUMBER_SINT64_TYPE, (&mut out as *mut i64).cast()) } {
            Some(out)
        } else {
            None
        }
    }

    fn dict_f64(dict: *const c_void, key: *const c_void) -> Option<f64> {
        let val = unsafe { CFDictionaryGetValue(dict, key) };
        if val.is_null() {
            return None;
        }
        let mut out: f64 = 0.0;
        if unsafe { CFNumberGetValue(val, K_CF_NUMBER_FLOAT64_TYPE, (&mut out as *mut f64).cast()) } {
            Some(out)
        } else {
            None
        }
    }

    fn dict_string(dict: *const c_void, key: *const c_void) -> Option<String> {
        let val = unsafe { CFDictionaryGetValue(dict, key) };
        if val.is_null() {
            return None;
        }
        let len = unsafe { CFStringGetLength(val) };
        if len <= 0 {
            return Some(String::new());
        }
        let cap = (len as usize).saturating_mul(4).saturating_add(4);
        let mut buf = vec![0u8; cap];
        if !unsafe { CFStringGetCString(val, buf.as_mut_ptr(), cap as isize, K_CF_STRING_ENCODING_UTF8) } {
            return None;
        }
        let nul = buf.iter().position(|&b| b == 0).unwrap_or(buf.len());
        Some(String::from_utf8_lossy(&buf[..nul]).into_owned())
    }

    let options = if onscreen_only {
        K_CG_WINDOW_LIST_OPTION_ON_SCREEN_ONLY | K_CG_WINDOW_LIST_EXCLUDE_DESKTOP_ELEMENTS
    } else {
        K_CG_WINDOW_LIST_EXCLUDE_DESKTOP_ELEMENTS
    };
    let list_raw = unsafe { CGWindowListCopyWindowInfo(options, 0) };
    if list_raw.is_null() {
        return Vec::new();
    }
    let _list = CfPtr(list_raw);

    let key_layer = cf_key(b"kCGWindowLayer");
    let key_pid = cf_key(b"kCGWindowOwnerPID");
    let key_sharing = cf_key(b"kCGWindowSharingState");
    let key_alpha = cf_key(b"kCGWindowAlpha");
    let key_num = cf_key(b"kCGWindowNumber");
    let key_bounds = cf_key(b"kCGWindowBounds");
    let key_name = cf_key(b"kCGWindowName");
    let key_owner = cf_key(b"kCGWindowOwnerName");
    if [
        key_layer.0,
        key_pid.0,
        key_sharing.0,
        key_alpha.0,
        key_num.0,
        key_bounds.0,
        key_name.0,
        key_owner.0,
    ]
    .iter()
    .any(|ptr| ptr.is_null())
    {
        return Vec::new();
    }

    let self_pid = i64::from(std::process::id());
    let count = unsafe { CFArrayGetCount(list_raw) };
    let mut items = Vec::new();
    for index in 0..count {
        let dict = unsafe { CFArrayGetValueAtIndex(list_raw, index) };
        if dict.is_null() {
            continue;
        }
        // Only match standard app windows (layer 0). System surfaces like Dock's
        // fullscreen layer-20 container sit ahead of real windows and return blank alpha.
        if dict_i64(dict, key_layer.0) != Some(0) {
            continue;
        }
        let Some(pid) = dict_i64(dict, key_pid.0) else { continue };
        if pid <= 0 || pid == self_pid {
            continue;
        }
        if dict_i64(dict, key_sharing.0).unwrap_or(0) == 0 {
            continue;
        }
        let alpha = dict_f64(dict, key_alpha.0).unwrap_or(1.0);
        if alpha <= 0.05 {
            continue;
        }
        let Some(win_num) = dict_i64(dict, key_num.0) else { continue };
        if win_num <= 0 {
            continue;
        }
        let bounds_ref = unsafe { CFDictionaryGetValue(dict, key_bounds.0) };
        if bounds_ref.is_null() {
            continue;
        }
        let mut rect = CgRect::default();
        if !unsafe { CGRectMakeWithDictionaryRepresentation(bounds_ref, &mut rect) } {
            continue;
        }
        let mut width = rect.size.width.round() as i32;
        let mut height = rect.size.height.round() as i32;
        if width < min_side || height < min_side {
            continue;
        }
        let Some(name) = dict_string(dict, key_name.0) else { continue };
        if name.trim().is_empty() {
            continue;
        }
        let owner = dict_string(dict, key_owner.0).unwrap_or_default();
        let title = format_window_title(&owner, &name);
        if verify_backing {
            let Some(img) = crate::capture_window_macos(win_num as u64) else {
                continue;
            };
            if img.width() == 0 || img.height() == 0 {
                continue;
            }
            width = img.width() as i32;
            height = img.height() as i32;
        }
        let x = rect.origin.x.round() as i32;
        let y = rect.origin.y.round() as i32;
        items.push(WindowInfo {
            id: win_num as u64,
            title,
            x: x - origin_x,
            y: y - origin_y,
            width,
            height,
            z: items.len() as u32,
        });
    }
    items
}

#[cfg(not(any(windows, target_os = "macos")))]
fn list_windows_xcap(origin_x: i32, origin_y: i32) -> Vec<WindowInfo> {
    let Ok(windows) = xcap::Window::all() else {
        return Vec::new();
    };
    let self_pid = std::process::id();
    let mut items = Vec::new();
    for (index, window) in windows.into_iter().enumerate() {
        if window.pid().ok() == Some(self_pid) {
            continue;
        }
        if window.is_minimized().unwrap_or(true) {
            continue;
        }
        let Ok(title) = window.title() else { continue };
        if title.trim().is_empty() {
            continue;
        }
        let Ok(x) = window.x() else { continue };
        let Ok(y) = window.y() else { continue };
        let Ok(width) = window.width() else { continue };
        let Ok(height) = window.height() else { continue };
        if width < 40 || height < 40 {
            continue;
        }
        let id = window.id().unwrap_or(0) as u64;
        items.push(WindowInfo {
            id,
            title,
            x: x - origin_x,
            y: y - origin_y,
            width: width as i32,
            height: height as i32,
            z: index as u32,
        });
    }
    items
}

#[cfg(windows)]
fn list_windows_win(origin_x: i32, origin_y: i32, desktop_w: i32, desktop_h: i32) -> Vec<WindowInfo> {
    use windows::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows::core::BOOL;
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetClassNameW, GetWindowLongW, GetWindowRect, GetWindowTextLengthW,
        GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindowVisible, GWL_EXSTYLE,
        WS_EX_LAYERED, WS_EX_TRANSPARENT,
    };

    struct Collect {
        origin_x: i32,
        origin_y: i32,
        desktop_w: i32,
        desktop_h: i32,
        pid: u32,
        items: Vec<WindowInfo>,
    }

    unsafe extern "system" fn each(hwnd: HWND, lparam: LPARAM) -> BOOL {
        each_window(hwnd, lparam)
    }

    fn each_window(hwnd: HWND, lparam: LPARAM) -> BOOL {
        unsafe {
        let collect = &mut *(lparam.0 as *mut Collect);
        if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
            return true.into();
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == collect.pid {
            return true.into();
        }
        let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE);
        if (ex_style & WS_EX_LAYERED.0 as i32) != 0 && (ex_style & WS_EX_TRANSPARENT.0 as i32) != 0 {
            return true.into();
        }
        let mut class_buf = [0u16; 64];
        let class_len = GetClassNameW(hwnd, &mut class_buf);
        if class_len > 0 {
            let class_name = String::from_utf16_lossy(&class_buf[..class_len as usize]);
            if matches!(
                class_name.as_str(),
                "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
            ) {
                return true.into();
            }
        }
        let mut cloaked = 0u32;
        let _ = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            &mut cloaked as *mut u32 as *mut _,
            std::mem::size_of::<u32>() as u32,
        );
        if cloaked != 0 {
            return true.into();
        }
        let mut rect = RECT::default();
        let extended = DwmGetWindowAttribute(
            hwnd,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            &mut rect as *mut RECT as *mut _,
            std::mem::size_of::<RECT>() as u32,
        );
        if extended.is_err() {
            let _ = GetWindowRect(hwnd, &mut rect);
        }
        let width = rect.right - rect.left;
        let height = rect.bottom - rect.top;
        if width < 48 || height < 48 {
            return true.into();
        }
        let length = GetWindowTextLengthW(hwnd);
        if length <= 0 {
            return true.into();
        }
        let mut buf = vec![0u16; length as usize + 1];
        let copied = GetWindowTextW(hwnd, &mut buf[..]);
        if copied <= 0 {
            return true.into();
        }
        let title = String::from_utf16_lossy(&buf[..copied as usize]).trim().to_string();
        if title.is_empty() {
            return true.into();
        }
        let x = rect.left - collect.origin_x;
        let y = rect.top - collect.origin_y;
        if x > collect.desktop_w || y > collect.desktop_h || x + width < 0 || y + height < 0 {
            return true.into();
        }
        let id = hwnd.0 as usize as u64;
        let z = collect.items.len() as u32;
        collect.items.push(WindowInfo { id, title, x, y, width, height, z });
        true.into()
        }
    }

    let mut collect = Collect {
        origin_x,
        origin_y,
        desktop_w,
        desktop_h,
        pid: std::process::id(),
        items: Vec::new(),
    };
    unsafe {
        let _ = EnumWindows(Some(each), LPARAM(&mut collect as *mut Collect as isize));
    }
    collect.items
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    #[test]
    fn list_windows_excludes_dock_and_zero_ids() {
        let windows = super::list_windows(0, 0, 1920, 1080);
        for win in windows {
            assert_ne!(win.id, 0);
            assert_ne!(win.title.trim(), "Dock");
        }
    }
}
