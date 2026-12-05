use std::sync::Arc;
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use super::{LiveControls, LiveEvent, LiveStatus, LiveTarget};

pub fn start(
    target: LiveTarget,
    controls: Arc<LiveControls>,
    on_event: Arc<dyn Fn(LiveEvent) + Send + Sync>,
) -> Result<JoinHandle<()>, String> {
    match &target {
        LiveTarget::Window { id, .. } if *id == 0 => return Err("无效的窗口句柄".into()),
        LiveTarget::Region { width, height, .. } if *width == 0 || *height == 0 => {
            return Err("选区尺寸无效".into());
        }
        _ => {}
    }

    let thread = thread::Builder::new()
        .name("shotlet-live-poll".into())
        .spawn(move || run_worker(target, controls, on_event))
        .map_err(|error| error.to_string())?;
    Ok(thread)
}

fn run_worker(
    target: LiveTarget,
    controls: Arc<LiveControls>,
    on_event: Arc<dyn Fn(LiveEvent) + Send + Sync>,
) {
    let mut was_minimized = false;
    let mut last_sent: Option<Arc<image::RgbaImage>> = None;
    #[cfg(not(target_os = "macos"))]
    let mut cached_window: Option<xcap::Window> = None;
    #[cfg(not(target_os = "macos"))]
    let mut last_probe = Instant::now() - Duration::from_secs(1);
    while !controls.should_stop() {
        if controls.is_paused() {
            thread::sleep(Duration::from_millis(100));
            continue;
        }
        let started = Instant::now();
        match &target {
            #[cfg(target_os = "macos")]
            LiveTarget::Window { id, crop } => {
                if let Some(mut image) = crate::capture_window_macos(*id).filter(has_visible_alpha) {
                    if was_minimized {
                        was_minimized = false;
                        last_sent = None;
                        on_event(LiveEvent::Status(LiveStatus::Live));
                    }
                    if controls.capture_cursor() {
                        if let Some((cx, cy)) = crate::window_cursor_offset_macos(*id, image.width(), image.height()) {
                            paint_arrow_cursor(&mut image, cx, cy);
                        }
                    }
                    let out = match crop {
                        Some(sub) => crate::crop_frozen(&image, sub.x, sub.y, sub.width, sub.height).ok(),
                        None => Some(image),
                    };
                    if let Some(frame) = out {
                        if frame.width() > 0
                            && frame.height() > 0
                            && has_visible_alpha(&frame)
                            && !last_sent.as_ref().is_some_and(|prev| same_frame(prev, &frame))
                        {
                            let arc = Arc::new(frame);
                            last_sent = Some(Arc::clone(&arc));
                            on_event(LiveEvent::Frame(arc));
                        }
                    }
                } else {
                    match crate::probe_window_status(*id) {
                        None => {
                            on_event(LiveEvent::Status(LiveStatus::Closed));
                            controls.request_stop();
                            break;
                        }
                        Some(_) => {
                            if !was_minimized {
                                was_minimized = true;
                                last_sent = None;
                                on_event(LiveEvent::Status(LiveStatus::Minimized));
                            }
                            thread::sleep(Duration::from_millis(120));
                            continue;
                        }
                    }
                }
            }
            #[cfg(not(target_os = "macos"))]
            LiveTarget::Window { id, crop } => {
                if cached_window.is_none() || last_probe.elapsed() >= Duration::from_millis(200) {
                    last_probe = Instant::now();
                    match crate::probe_window_status(*id) {
                        None => {
                            on_event(LiveEvent::Status(LiveStatus::Closed));
                            controls.request_stop();
                            break;
                        }
                        Some((false, ..)) => {
                            cached_window = None;
                            if !was_minimized {
                                was_minimized = true;
                                last_sent = None;
                                on_event(LiveEvent::Status(LiveStatus::Minimized));
                            }
                            thread::sleep(Duration::from_millis(120));
                            continue;
                        }
                        Some((true, ..)) => {
                            if was_minimized {
                                was_minimized = false;
                                last_sent = None;
                                on_event(LiveEvent::Status(LiveStatus::Live));
                            }
                        }
                    }
                }
                if was_minimized {
                    thread::sleep(Duration::from_millis(120));
                    continue;
                }
                if cached_window.is_none() {
                    if let Ok(windows) = xcap::Window::all() {
                        cached_window = windows
                            .into_iter()
                            .find(|win| win.id().ok().map(|v| v as u64) == Some(*id));
                    }
                }
                if let Some(win) = cached_window.as_ref() {
                    match win.capture_image() {
                        Ok(image) => {
                            let out = match crop {
                                Some(sub) => crate::crop_frozen(&image, sub.x, sub.y, sub.width, sub.height).ok(),
                                None => Some(image),
                            };
                            if let Some(frame) = out {
                                if frame.width() > 0
                                    && frame.height() > 0
                                    && has_visible_alpha(&frame)
                                    && !last_sent.as_ref().is_some_and(|prev| same_frame(prev, &frame))
                                {
                                    let arc = Arc::new(frame);
                                    last_sent = Some(Arc::clone(&arc));
                                    on_event(LiveEvent::Frame(arc));
                                }
                            }
                        }
                        Err(_) => {
                            cached_window = None;
                            last_probe = Instant::now() - Duration::from_secs(1);
                        }
                    }
                }
            }
            LiveTarget::Region { x, y, width, height } => {
                if let Ok(image) = crate::capture_rect(*x, *y, *width, *height) {
                    if image.width() > 0
                        && image.height() > 0
                        && has_visible_alpha(&image)
                        && !last_sent.as_ref().is_some_and(|prev| same_frame(prev, &image))
                    {
                        let arc = Arc::new(image);
                        last_sent = Some(Arc::clone(&arc));
                        on_event(LiveEvent::Frame(arc));
                    }
                }
            }
        }
        let elapsed = started.elapsed();
        let interval = controls.frame_interval();
        if elapsed < interval {
            thread::sleep(interval - elapsed);
        }
    }
}

fn same_frame(a: &image::RgbaImage, b: &image::RgbaImage) -> bool {
    a.dimensions() == b.dimensions() && a.as_raw() == b.as_raw()
}

#[cfg(any(target_os = "macos", test))]
fn paint_arrow_cursor(image: &mut image::RgbaImage, x: i32, y: i32) {
    const ROWS: [&[u8]; 18] = [
        b"W.",
        b"WB.",
        b"WBB.",
        b"WBBB.",
        b"WBBBB.",
        b"WBBBBB.",
        b"WBBBBBB.",
        b"WBBBBBBB.",
        b"WBBBBBBBB.",
        b"WBBBBBBBBB.",
        b"WBBBBWWWWW.",
        b"WBBWBBW...",
        b"WBW.WBBW..",
        b"WW..WBBW..",
        b"W....WBBW.",
        b".....WBBW.",
        b"......WW..",
        b"..........",
    ];
    let img_w = image.width() as i32;
    let img_h = image.height() as i32;
    for (dy, row) in ROWS.iter().enumerate() {
        let py = y + dy as i32;
        if py < 0 || py >= img_h {
            continue;
        }
        for (dx, &cell) in row.iter().enumerate() {
            let px = x + dx as i32;
            if px < 0 || px >= img_w {
                continue;
            }
            let pixel = match cell {
                b'W' => image::Rgba([255, 255, 255, 255]),
                b'B' => image::Rgba([20, 22, 26, 255]),
                _ => continue,
            };
            image.put_pixel(px as u32, py as u32, pixel);
        }
    }
}

fn has_visible_alpha(image: &image::RgbaImage) -> bool {
    let raw = image.as_raw();
    if raw.len() < 4 {
        return false;
    }
    raw.chunks_exact(64).any(|chunk| chunk[3] != 0)
        || raw.chunks_exact(4).any(|px| px[3] != 0)
}

#[cfg(test)]
mod tests {
    use super::has_visible_alpha;
    use image::{Rgba, RgbaImage};

    #[test]
    fn rejects_all_transparent_frames_and_accepts_visible_ones() {
        let blank = RgbaImage::from_pixel(8, 8, Rgba([0, 0, 0, 0]));
        assert!(!has_visible_alpha(&blank));

        let mut partial = blank;
        partial.put_pixel(7, 7, Rgba([10, 20, 30, 255]));
        assert!(has_visible_alpha(&partial));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn capture_window_macos_rejects_zero_id() {
        assert!(crate::capture_window_macos(0).is_none());
    }

    #[test]
    fn same_frame_detects_identical_pixels() {
        let a = RgbaImage::from_pixel(4, 4, Rgba([1, 2, 3, 255]));
        let b = RgbaImage::from_pixel(4, 4, Rgba([1, 2, 3, 255]));
        let mut c = b.clone();
        c.put_pixel(3, 3, Rgba([9, 8, 7, 255]));
        assert!(super::same_frame(&a, &b));
        assert!(!super::same_frame(&a, &c));
    }

    #[test]
    fn paint_arrow_cursor_draws_visible_pixels_within_bounds() {
        let mut canvas = RgbaImage::from_pixel(32, 32, Rgba([100, 100, 100, 255]));
        super::paint_arrow_cursor(&mut canvas, 4, 4);
        assert_eq!(canvas.get_pixel(4, 4).0, [255, 255, 255, 255]);
        assert_eq!(canvas.get_pixel(5, 5).0, [20, 22, 26, 255]);
    }
}
