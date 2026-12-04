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
    while !controls.should_stop() {
        if controls.is_paused() {
            thread::sleep(Duration::from_millis(100));
            continue;
        }
        let started = Instant::now();
        match &target {
            LiveTarget::Window { id, crop } => {
                let Ok(windows) = xcap::Window::all() else {
                    thread::sleep(Duration::from_millis(250));
                    continue;
                };
                let found = windows
                    .into_iter()
                    .find(|win| win.id().ok().map(|v| v as u64) == Some(*id));
                let Some(win) = found else {
                    on_event(LiveEvent::Status(LiveStatus::Closed));
                    controls.request_stop();
                    break;
                };
                let minimized = win.is_minimized().unwrap_or(false);
                if minimized != was_minimized {
                    was_minimized = minimized;
                    on_event(LiveEvent::Status(if minimized {
                        LiveStatus::Minimized
                    } else {
                        LiveStatus::Live
                    }));
                }
                if !minimized {
                    if let Ok(image) = win.capture_image() {
                        let out = match crop {
                            Some(sub) => crate::crop_frozen(&image, sub.x, sub.y, sub.width, sub.height).ok(),
                            None => Some(image),
                        };
                        if let Some(frame) = out {
                            if frame.width() > 0 && frame.height() > 0 {
                                on_event(LiveEvent::Frame(Arc::new(frame)));
                            }
                        }
                    }
                }
            }
            LiveTarget::Region { x, y, width, height } => {
                if let Ok(image) = crate::capture_rect(*x, *y, *width, *height) {
                    if image.width() > 0 && image.height() > 0 {
                        on_event(LiveEvent::Frame(Arc::new(image)));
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
