//! One record per pin window. The shell places the window. This module does not.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, MutexGuard};

use image::RgbaImage;

pub use crate::capture::live::{
    clamp_fps, LiveControls, LiveCrop, LiveEvent, LivePinInfo, LivePinStatus, LiveStatus,
    LiveStream, LiveTarget,
};

pub type PinImage = Arc<RgbaImage>;

use crate::state::AppState;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PinPhase {
    Warming,
    Standby,
    Assigned,
    Shown,
}

/// The cut on the desktop, in the same pixels the window position uses.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PinCut {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

/// Outer window rectangle the shell last asked for, including the glow margin.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PinFrame {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ResizeDir {
    N,
    S,
    E,
    W,
    NE,
    NW,
    SE,
    SW,
}

impl ResizeDir {
    pub fn parse(value: &str) -> Option<Self> {
        match value.trim().to_ascii_lowercase().as_str() {
            "n" => Some(Self::N),
            "s" => Some(Self::S),
            "e" => Some(Self::E),
            "w" => Some(Self::W),
            "ne" => Some(Self::NE),
            "nw" => Some(Self::NW),
            "se" => Some(Self::SE),
            "sw" => Some(Self::SW),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ResizeDrag {
    pub dir: ResizeDir,
    pub start_frame: PinFrame,
    pub start_cursor: (i32, i32),
    pub content_w: u32,
    pub content_h: u32,
}

pub struct LivePinState {
    pub kind: String,
    pub title: String,
    pub status: LivePinStatus,
    pub source_status: LiveStatus,
    pub topmost: bool,
    pub all_workspaces: bool,
    pub seq: u64,
    pub stream: Option<LiveStream>,
    pub controls: Arc<LiveControls>,
}

pub struct PinSlot {
    pub phase: PinPhase,
    pub group: u8,
    pub image: Option<Arc<RgbaImage>>,
    /// Unmarked crop kept until `pin_history` records it. Not the picture on screen.
    pub base: Option<Arc<RgbaImage>>,
    pub file: Option<PathBuf>,
    pub cut: Option<PinCut>,
    pub frame: Option<PinFrame>,
    pub resize: Option<ResizeDrag>,
    pub live: Option<LivePinState>,
}

#[derive(Default)]
pub struct PinBook {
    slots: HashMap<String, PinSlot>,
}

fn book(state: &AppState) -> MutexGuard<'_, PinBook> {
    state.pins.lock().unwrap_or_else(|poison| poison.into_inner())
}

fn label_of(id: &str) -> String {
    if id.starts_with("pin-") {
        id.to_string()
    } else {
        format!("pin-{id}")
    }
}

fn id_of(label: &str) -> &str {
    label.strip_prefix("pin-").unwrap_or(label)
}

fn blank() -> PinSlot {
    PinSlot {
        phase: PinPhase::Warming,
        group: 0,
        image: None,
        base: None,
        file: None,
        cut: None,
        frame: None,
        resize: None,
        live: None,
    }
}

pub fn warm(state: &AppState, label: &str) {
    book(state).slots.entry(label.to_string()).or_insert_with(blank);
}

/// Only a window that is still warming becomes standby. A second report does nothing.
pub fn report_standby(state: &AppState, label: &str) -> bool {
    let mut book = book(state);
    let Some(slot) = book.slots.get_mut(label) else {
        return false;
    };
    if slot.phase != PinPhase::Warming {
        return false;
    }
    slot.phase = PinPhase::Standby;
    true
}

/// Standby becomes assigned. A second take finds nothing.
pub fn take_standby(state: &AppState) -> Option<String> {
    let mut book = book(state);
    let label = book
        .slots
        .iter()
        .find(|(_, slot)| slot.phase == PinPhase::Standby)
        .map(|(label, _)| label.clone())?;
    if let Some(slot) = book.slots.get_mut(&label) {
        slot.phase = PinPhase::Assigned;
    }
    Some(label)
}

/// The first time an assigned window is shown. Later calls stay false.
pub fn mark_shown(state: &AppState, label: &str) -> bool {
    let mut book = book(state);
    let Some(slot) = book.slots.get_mut(label) else {
        return false;
    };
    if slot.phase != PinPhase::Assigned {
        return false;
    }
    slot.phase = PinPhase::Shown;
    true
}

pub fn forget(state: &AppState, label: &str) {
    book(state).slots.remove(label);
}

pub fn needs_spare(state: &AppState) -> bool {
    !book(state).slots.values().any(|slot| matches!(slot.phase, PinPhase::Warming | PinPhase::Standby))
}

pub fn assign(state: &AppState, label: &str, group: u8, image: Option<Arc<RgbaImage>>, file: Option<PathBuf>, cut: PinCut) {
    let mut slots = book(state);
    let slot = slots.slots.entry(label.to_string()).or_insert_with(blank);
    slot.phase = PinPhase::Assigned;
    slot.group = group;
    slot.image = image;
    slot.base = None;
    slot.file = file;
    slot.cut = Some(cut);
    slot.resize = None;
    slot.live = None;
}

pub fn start_live(
    target: LiveTarget,
    fps: u32,
    on_event: Arc<dyn Fn(LiveEvent) + Send + Sync>,
) -> Result<LiveStream, String> {
    crate::capture::live::start(target, fps, on_event)
}

fn live_info_from_slot(label: &str, slot: &PinSlot) -> Option<LivePinInfo> {
    let live = slot.live.as_ref()?;
    let (width, height) = slot
        .image
        .as_ref()
        .map(|img| (img.width(), img.height()))
        .or_else(|| slot.cut.map(|cut| (cut.width, cut.height)))
        .unwrap_or((1, 1));
    let paused = live.controls.is_paused();
    let status = if paused && live.source_status == LiveStatus::Live {
        LivePinStatus::Paused
    } else {
        live.status
    };
    Some(LivePinInfo {
        id: id_of(label).to_string(),
        kind: live.kind.clone(),
        title: live.title.clone(),
        fps: live.controls.fps(),
        paused,
        topmost: live.topmost,
        all_workspaces: live.all_workspaces,
        status: status.as_str().to_string(),
        width,
        height,
    })
}

pub fn attach_live(
    state: &AppState,
    label: &str,
    kind: String,
    title: String,
    stream: LiveStream,
    topmost: bool,
    all_workspaces: bool,
) {
    let controls = stream.controls();
    if let Some(slot) = book(state).slots.get_mut(label) {
        slot.live = Some(LivePinState {
            kind,
            title,
            status: LivePinStatus::Live,
            source_status: LiveStatus::Live,
            topmost,
            all_workspaces,
            seq: 0,
            stream: Some(stream),
            controls,
        });
    }
}

pub fn update_live_frame(state: &AppState, label: &str, image: PinImage) -> Option<(u64, u32, u32)> {
    let mut book = book(state);
    let slot = book.slots.get_mut(label)?;
    let new_w = image.width().max(1);
    let new_h = image.height().max(1);
    if let Some((old_w, old_h)) = slot.image.as_ref().map(|prev| (prev.width().max(1), prev.height().max(1))) {
        if (old_w != new_w || old_h != new_h)
            && slot.live.as_ref().is_some_and(|live| live.kind == "window")
        {
            if let Some(cut) = slot.cut.as_mut() {
                cut.width = ((cut.width as f64) * (new_w as f64 / old_w as f64)).round().max(1.0) as u32;
                cut.height = ((cut.height as f64) * (new_h as f64 / old_h as f64)).round().max(1.0) as u32;
            }
        }
    }
    slot.image = Some(image);
    let live = slot.live.as_mut()?;
    live.seq = live.seq.saturating_add(1);
    Some((live.seq, new_w, new_h))
}

pub fn set_live_status(state: &AppState, label: &str, source_status: LiveStatus) -> Option<LivePinInfo> {
    let mut book = book(state);
    let slot = book.slots.get_mut(label)?;
    let live = slot.live.as_mut()?;
    live.source_status = source_status;
    live.status = match source_status {
        LiveStatus::Live => LivePinStatus::Live,
        LiveStatus::Minimized => LivePinStatus::Minimized,
        LiveStatus::Closed => {
            live.stream.take();
            LivePinStatus::Closed
        }
    };
    live_info_from_slot(label, slot)
}

pub fn set_live_paused(state: &AppState, id_or_label: &str, paused: bool) -> Option<LivePinInfo> {
    let key = label_of(id_or_label);
    let mut book = book(state);
    let slot = book.slots.get_mut(&key)?;
    let live = slot.live.as_mut()?;
    live.controls.set_paused(paused);
    live_info_from_slot(&key, slot)
}

pub fn set_live_fps(state: &AppState, id_or_label: &str, fps: u32) -> Option<LivePinInfo> {
    let key = label_of(id_or_label);
    let mut book = book(state);
    let slot = book.slots.get_mut(&key)?;
    let live = slot.live.as_mut()?;
    live.controls.set_fps(fps);
    live_info_from_slot(&key, slot)
}

pub fn set_live_flags(
    state: &AppState,
    id_or_label: &str,
    topmost: Option<bool>,
    all_workspaces: Option<bool>,
) -> Option<LivePinInfo> {
    let key = label_of(id_or_label);
    let mut book = book(state);
    let slot = book.slots.get_mut(&key)?;
    let live = slot.live.as_mut()?;
    if let Some(value) = topmost {
        live.topmost = value;
    }
    if let Some(value) = all_workspaces {
        live.all_workspaces = value;
    }
    live_info_from_slot(&key, slot)
}

pub fn live_info(state: &AppState, id_or_label: &str) -> Option<LivePinInfo> {
    let key = label_of(id_or_label);
    let book = book(state);
    let slot = book.slots.get(&key)?;
    live_info_from_slot(&key, slot)
}

pub fn is_live(state: &AppState, id_or_label: &str) -> bool {
    let key = label_of(id_or_label);
    book(state).slots.get(&key).is_some_and(|slot| slot.live.is_some())
}

pub fn live_topmost(state: &AppState, id_or_label: &str) -> bool {
    let key = label_of(id_or_label);
    book(state)
        .slots
        .get(&key)
        .and_then(|slot| slot.live.as_ref())
        .map_or(true, |live| live.topmost)
}

pub fn note_base(state: &AppState, label: &str, base: PinImage) {
    if let Some(slot) = book(state).slots.get_mut(label) {
        slot.base = Some(base);
    }
}

pub fn take_base(state: &AppState, id: &str) -> Option<PinImage> {
    book(state).slots.get_mut(&label_of(id)).and_then(|slot| slot.base.take())
}

pub fn note_frame(state: &AppState, label: &str, frame: PinFrame) {
    if let Some(slot) = book(state).slots.get_mut(label) {
        slot.frame = Some(frame);
    }
}

pub fn frame_of(state: &AppState, label: &str) -> Option<PinFrame> {
    book(state).slots.get(label).and_then(|slot| slot.frame)
}

pub fn content_size(state: &AppState, label: &str) -> Option<(u32, u32)> {
    book(state).slots.get(label).and_then(|slot| slot.cut.map(|cut| (cut.width.max(1), cut.height.max(1))))
}

pub fn live_files(state: &AppState) -> Vec<PathBuf> {
    book(state).slots.values().filter_map(|slot| slot.file.clone()).collect()
}

pub fn file_path(state: &AppState, id: &str) -> Result<String, String> {
    book(state)
        .slots
        .get(&label_of(id))
        .and_then(|slot| slot.file.as_ref())
        .map(|path| path.to_string_lossy().to_string())
        .filter(|path| !path.is_empty())
        .ok_or_else(|| "贴图已经失效".into())
}

pub fn image_of(state: &AppState, id: &str) -> Option<Arc<RgbaImage>> {
    book(state).slots.get(&label_of(id)).and_then(|slot| slot.image.clone())
}

pub fn set_file(state: &AppState, label: &str, file: PathBuf) {
    if let Some(slot) = book(state).slots.get_mut(label) {
        slot.file = Some(file);
    }
}

pub fn release_image(state: &AppState, label: &str) {
    if let Some(slot) = book(state).slots.get_mut(label) {
        slot.image = None;
    }
}

/// Ids of windows that already have a picture, without the `pin-` prefix.
pub fn groups(state: &AppState) -> HashMap<String, u8> {
    book(state)
        .slots
        .iter()
        .filter(|(_, slot)| matches!(slot.phase, PinPhase::Assigned | PinPhase::Shown))
        .map(|(label, slot)| (id_of(label).to_string(), slot.group))
        .collect()
}

pub fn active_labels(state: &AppState) -> Vec<String> {
    book(state)
        .slots
        .iter()
        .filter(|(_, slot)| matches!(slot.phase, PinPhase::Assigned | PinPhase::Shown))
        .map(|(label, _)| label.clone())
        .collect()
}

/// Window rectangle centered on `center`, grown from the scale-1 cut.
pub fn zoomed_frame(content_w: u32, content_h: u32, scale: f64, center_x: i32, center_y: i32, glow: i32) -> PinFrame {
    zoomed_frame_with_top(content_w, content_h, scale, center_x, center_y, glow, 0)
}

/// Window rectangle centered on the picture (`pic_center`), with extra header height above it.
pub fn zoomed_frame_with_top(
    content_w: u32,
    content_h: u32,
    scale: f64,
    pic_center_x: i32,
    pic_center_y: i32,
    glow: i32,
    top_extra: i32,
) -> PinFrame {
    let scale = if scale.is_finite() { scale.clamp(0.2, 4.0) } else { 1.0 };
    let pic_w = ((content_w.max(1) as f64) * scale).round().max(1.0) as i32;
    let pic_h = ((content_h.max(1) as f64) * scale).round().max(1.0) as i32;
    let width = pic_w + glow.saturating_mul(2);
    let height = pic_h + glow.saturating_mul(2) + top_extra;
    PinFrame {
        x: pic_center_x - width / 2,
        y: pic_center_y - pic_h / 2 - glow - top_extra,
        width,
        height,
    }
}

/// Aspect-ratio-locked resize frame anchored to the opposite corner or edge.
pub fn resized_frame(drag: &ResizeDrag, cursor_x: i32, cursor_y: i32, glow: i32) -> (PinFrame, f64) {
    resized_frame_with_top(drag, cursor_x, cursor_y, glow, 0)
}

/// Aspect-ratio-locked resize frame accounting for an extra header bar above the picture.
pub fn resized_frame_with_top(
    drag: &ResizeDrag,
    cursor_x: i32,
    cursor_y: i32,
    glow: i32,
    top_extra: i32,
) -> (PinFrame, f64) {
    let pic_left = drag.start_frame.x + glow;
    let pic_top = drag.start_frame.y + glow + top_extra;
    let pic_right = drag.start_frame.x + drag.start_frame.width - glow;
    let pic_bottom = drag.start_frame.y + drag.start_frame.height - glow;
    let start_w = (pic_right - pic_left).max(1) as f64;
    let start_h = (pic_bottom - pic_top).max(1) as f64;
    let center_x = (pic_left + pic_right) as f64 * 0.5;
    let center_y = (pic_top + pic_bottom) as f64 * 0.5;

    let cw = drag.content_w.max(1) as f64;
    let ch = drag.content_h.max(1) as f64;
    let dx = (cursor_x - drag.start_cursor.0) as f64;
    let dy = (cursor_y - drag.start_cursor.1) as f64;

    let raw_scale = match drag.dir {
        ResizeDir::E => (start_w + dx) / cw,
        ResizeDir::W => (start_w - dx) / cw,
        ResizeDir::S => (start_h + dy) / ch,
        ResizeDir::N => (start_h - dy) / ch,
        ResizeDir::NE | ResizeDir::NW | ResizeDir::SE | ResizeDir::SW => {
            let sx = if matches!(drag.dir, ResizeDir::NE | ResizeDir::SE) { dx } else { -dx };
            let sy = if matches!(drag.dir, ResizeDir::SE | ResizeDir::SW) { dy } else { -dy };
            ((start_w + sx) * cw + (start_h + sy) * ch) / (cw * cw + ch * ch)
        }
    };

    let min_side = cw.min(ch);
    let min_scale = if min_side < 48.0 {
        0.2
    } else {
        (48.0 / min_side).clamp(0.2, 1.0)
    };
    let scale = if raw_scale.is_finite() {
        raw_scale.clamp(min_scale, 4.0)
    } else {
        1.0
    };

    let new_w = (cw * scale).round().max(1.0) as i32;
    let new_h = (ch * scale).round().max(1.0) as i32;

    let new_pic_left = match drag.dir {
        ResizeDir::E | ResizeDir::NE | ResizeDir::SE => pic_left,
        ResizeDir::W | ResizeDir::NW | ResizeDir::SW => pic_right - new_w,
        ResizeDir::N | ResizeDir::S => (center_x - new_w as f64 * 0.5).round() as i32,
    };
    let new_pic_top = match drag.dir {
        ResizeDir::S | ResizeDir::SE | ResizeDir::SW => pic_top,
        ResizeDir::N | ResizeDir::NE | ResizeDir::NW => pic_bottom - new_h,
        ResizeDir::E | ResizeDir::W => (center_y - new_h as f64 * 0.5).round() as i32,
    };

    (
        PinFrame {
            x: new_pic_left - glow,
            y: new_pic_top - glow - top_extra,
            width: new_w + glow.saturating_mul(2),
            height: new_h + glow.saturating_mul(2) + top_extra,
        },
        scale,
    )
}

pub fn begin_resize(
    state: &AppState,
    label: &str,
    dir: &str,
    current_frame: PinFrame,
    cursor: (i32, i32),
) -> bool {
    let Some(dir) = ResizeDir::parse(dir) else {
        return false;
    };
    let mut book = book(state);
    let Some(slot) = book.slots.get_mut(label) else {
        return false;
    };
    let Some(cut) = slot.cut else {
        return false;
    };
    slot.resize = Some(ResizeDrag {
        dir,
        start_frame: current_frame,
        start_cursor: cursor,
        content_w: cut.width.max(1),
        content_h: cut.height.max(1),
    });
    true
}

pub fn step_resize(state: &AppState, label: &str, cursor: (i32, i32), glow: i32) -> Option<(PinFrame, f64)> {
    step_resize_with_top(state, label, cursor, glow, 0)
}

pub fn step_resize_with_top(
    state: &AppState,
    label: &str,
    cursor: (i32, i32),
    glow: i32,
    top_extra: i32,
) -> Option<(PinFrame, f64)> {
    let book = book(state);
    let drag = book.slots.get(label)?.resize?;
    Some(resized_frame_with_top(&drag, cursor.0, cursor.1, glow, top_extra))
}

pub fn end_resize(state: &AppState, label: &str) {
    if let Some(slot) = book(state).slots.get_mut(label) {
        slot.resize = None;
    }
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;
    use std::sync::Arc;

    use image::{Rgba, RgbaImage};

    use super::{assign, forget, file_path, image_of, mark_shown, report_standby, take_standby, warm, zoomed_frame, PinCut};
    use crate::settings::Settings;
    use crate::state::AppState;

    fn state() -> AppState {
        AppState::new(Settings::default())
    }

    #[test]
    fn three_reports_leave_one_standby_and_the_next_take_is_empty() {
        let state = state();
        warm(&state, "pin-a");
        assert!(report_standby(&state, "pin-a"));
        assert!(!report_standby(&state, "pin-a"));
        assert!(!report_standby(&state, "pin-a"));
        assert_eq!(take_standby(&state).as_deref(), Some("pin-a"));
        assert_eq!(take_standby(&state), None);
    }

    #[test]
    fn an_assigned_window_does_not_go_back_to_standby() {
        let state = state();
        warm(&state, "pin-a");
        assert!(report_standby(&state, "pin-a"));
        assert!(take_standby(&state).is_some());
        assert!(!report_standby(&state, "pin-a"));
        assert_eq!(take_standby(&state), None);
    }

    #[test]
    fn mark_shown_is_only_true_the_first_time() {
        let state = state();
        warm(&state, "pin-a");
        report_standby(&state, "pin-a");
        take_standby(&state);
        assert!(mark_shown(&state, "pin-a"));
        assert!(!mark_shown(&state, "pin-a"));
    }

    #[test]
    fn forget_drops_the_pixels_and_the_file() {
        let state = state();
        let image = Arc::new(RgbaImage::from_pixel(2, 2, Rgba([1, 2, 3, 255])));
        assign(
            &state,
            "pin-a",
            1,
            Some(image),
            Some(PathBuf::from("pin.png")),
            PinCut { x: 4, y: 5, width: 6, height: 7 },
        );
        assert_eq!(file_path(&state, "a").unwrap(), "pin.png");
        assert!(image_of(&state, "a").is_some());
        forget(&state, "pin-a");
        assert!(file_path(&state, "a").is_err());
        assert!(image_of(&state, "pin-a").is_none());
    }

    #[test]
    fn zoom_grows_around_the_current_center() {
        let frame = zoomed_frame(100, 50, 2.0, 200, 100, 22);
        assert_eq!((frame.width, frame.height), (244, 144));
        assert_eq!(frame.x + frame.width / 2, 200);
        assert_eq!(frame.y + frame.height / 2, 100);
    }

    #[test]
    fn live_pin_lifecycle_updates_fps_pause_flags_and_status() {
        use super::{
            attach_live, is_live, live_info, live_topmost, set_live_flags, set_live_fps,
            set_live_paused, set_live_status, update_live_frame, LiveControls, LivePinState,
            LivePinStatus, LiveStatus,
        };
        let state = state();
        let initial = Arc::new(RgbaImage::from_pixel(100, 60, Rgba([1, 2, 3, 255])));
        assign(
            &state,
            "pin-live-1",
            0,
            Some(initial),
            None,
            PinCut { x: 10, y: 20, width: 100, height: 60 },
        );
        // Attach using a stopped stream via LivePinState directly, or test attach_live with a dummy stream.
        let controls = Arc::new(LiveControls::new(15));
        {
            let mut book = state.pins.lock().unwrap();
            book.slots.get_mut("pin-live-1").unwrap().live = Some(LivePinState {
                kind: "window".into(),
                title: "Demo".into(),
                status: LivePinStatus::Live,
                source_status: LiveStatus::Live,
                topmost: true,
                all_workspaces: true,
                seq: 0,
                stream: None,
                controls,
            });
        }
        assert!(is_live(&state, "live-1"));
        assert!(live_topmost(&state, "pin-live-1"));
        let info = live_info(&state, "live-1").unwrap();
        assert_eq!((info.fps, info.paused, info.status.as_str()), (15, false, "live"));

        let paused = set_live_paused(&state, "live-1", true).unwrap();
        assert!(paused.paused);
        assert_eq!(paused.status, "paused");

        let fps_updated = set_live_fps(&state, "live-1", 28).unwrap();
        assert_eq!(fps_updated.fps, 30);

        let flagged = set_live_flags(&state, "live-1", Some(false), Some(false)).unwrap();
        assert!(!flagged.topmost);
        assert!(!flagged.all_workspaces);
        assert!(!live_topmost(&state, "pin-live-1"));

        let minimized = set_live_status(&state, "pin-live-1", LiveStatus::Minimized).unwrap();
        assert_eq!(minimized.status, "minimized");

        let next_frame = Arc::new(RgbaImage::from_pixel(200, 120, Rgba([4, 5, 6, 255])));
        let (seq, w, h) = update_live_frame(&state, "pin-live-1", next_frame).unwrap();
        assert_eq!((seq, w, h), (1, 200, 120));
        assert_eq!(super::content_size(&state, "pin-live-1"), Some((200, 120)));

        let closed = set_live_status(&state, "pin-live-1", LiveStatus::Closed).unwrap();
        assert_eq!(closed.status, "closed");
        let _ = attach_live;

        forget(&state, "pin-live-1");
        assert!(!is_live(&state, "live-1"));
    }

    #[test]
    fn resized_frame_locks_aspect_and_anchors_opposite_side() {
        use super::{resized_frame, PinFrame, ResizeDir, ResizeDrag};
        let glow = 22;
        let start = PinFrame {
            x: 100 - glow,
            y: 80 - glow,
            width: 200 + glow * 2,
            height: 100 + glow * 2,
        };

        // SE drag: top-left (100, 80) stays anchored, aspect 2:1 preserved.
        let se_drag = ResizeDrag {
            dir: ResizeDir::SE,
            start_frame: start,
            start_cursor: (300, 180),
            content_w: 200,
            content_h: 100,
        };
        let (se_frame, se_scale) = resized_frame(&se_drag, 400, 230, glow);
        assert!((se_scale - 1.5).abs() < 1e-6);
        assert_eq!(se_frame.x + glow, 100);
        assert_eq!(se_frame.y + glow, 80);
        assert_eq!(se_frame.width - glow * 2, 300);
        assert_eq!(se_frame.height - glow * 2, 150);

        // NW drag: bottom-right (300, 180) stays anchored.
        let nw_drag = ResizeDrag {
            dir: ResizeDir::NW,
            start_frame: start,
            start_cursor: (100, 80),
            content_w: 200,
            content_h: 100,
        };
        let (nw_frame, nw_scale) = resized_frame(&nw_drag, 0, 30, glow);
        assert!((nw_scale - 1.5).abs() < 1e-6);
        assert_eq!(nw_frame.x + nw_frame.width - glow, 300);
        assert_eq!(nw_frame.y + nw_frame.height - glow, 180);
        assert_eq!(nw_frame.width - glow * 2, 300);
        assert_eq!(nw_frame.height - glow * 2, 150);

        // E drag: left edge stays at 100, vertical center stays at 130.
        let e_drag = ResizeDrag {
            dir: ResizeDir::E,
            start_frame: start,
            start_cursor: (300, 130),
            content_w: 200,
            content_h: 100,
        };
        let (e_frame, e_scale) = resized_frame(&e_drag, 500, 130, glow);
        assert!((e_scale - 2.0).abs() < 1e-6);
        assert_eq!(e_frame.x + glow, 100);
        assert_eq!(e_frame.width - glow * 2, 400);
        assert_eq!(e_frame.height - glow * 2, 200);
        assert_eq!((e_frame.y + glow) + (e_frame.height - glow * 2) / 2, 130);

        // Clamps minimum scale so window doesn't collapse.
        let (_, tiny_scale) = resized_frame(&se_drag, 0, 0, glow);
        assert!((tiny_scale - 0.48).abs() < 1e-6);
    }

    #[test]
    fn zoom_and_resize_with_top_preserve_picture_anchor() {
        use super::{resized_frame_with_top, zoomed_frame_with_top, PinFrame, ResizeDir, ResizeDrag};
        let glow = 22;
        for top_extra in [36, 72] {
            let zoomed = zoomed_frame_with_top(100, 50, 2.0, 200, 150, glow, top_extra);
            let pic_w = zoomed.width - glow * 2;
            let pic_h = zoomed.height - glow * 2 - top_extra;
            assert_eq!((pic_w, pic_h), (200, 100));
            assert_eq!(zoomed.x + zoomed.width / 2, 200);
            assert_eq!(zoomed.y + glow + top_extra + pic_h / 2, 150);

            let start = PinFrame {
                x: 100 - glow,
                y: 120 - glow - top_extra,
                width: 200 + glow * 2,
                height: 100 + glow * 2 + top_extra,
            };
            let se_drag = ResizeDrag {
                dir: ResizeDir::SE,
                start_frame: start,
                start_cursor: (300, 220),
                content_w: 200,
                content_h: 100,
            };
            let (se_frame, se_scale) = resized_frame_with_top(&se_drag, 400, 270, glow, top_extra);
            assert!((se_scale - 1.5).abs() < 1e-6);
            assert_eq!(se_frame.x + glow, 100);
            assert_eq!(se_frame.y + glow + top_extra, 120);
            assert_eq!(se_frame.width - glow * 2, 300);
            assert_eq!(se_frame.height - glow * 2 - top_extra, 150);

            let nw_drag = ResizeDrag {
                dir: ResizeDir::NW,
                start_frame: start,
                start_cursor: (100, 120),
                content_w: 200,
                content_h: 100,
            };
            let (nw_frame, nw_scale) = resized_frame_with_top(&nw_drag, 0, 70, glow, top_extra);
            assert!((nw_scale - 1.5).abs() < 1e-6);
            assert_eq!(nw_frame.x + nw_frame.width - glow, 300);
            assert_eq!(nw_frame.y + nw_frame.height - glow, 220);
            assert_eq!(nw_frame.y + glow + top_extra, 70);
        }
    }
}
