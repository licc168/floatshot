use std::collections::HashMap;
use std::path::PathBuf;

use serde::Serialize;

use crate::capture::live::LiveCrop;
use crate::record::{self, RecordTarget, Recorder};
use crate::state::AppState;
use crate::util::{err, new_id};

#[derive(Clone, Copy, Debug)]
pub struct RecordBox {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Debug)]
pub struct PendingRecord {
    pub id: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub region_box: RecordBox,
    pub window_id: Option<u64>,
    pub window_title: String,
    pub window_crop: Option<(i32, i32, u32, u32)>,
}

struct SessionSlot {
    pending: Option<PendingRecord>,
    recorder: Option<Recorder>,
    window_id: Option<u64>,
    window_title: String,
    used_window: bool,
}

#[derive(Default)]
pub struct RecordBook {
    slots: HashMap<String, SessionSlot>,
    order: Vec<String>,
}

impl RecordBook {
    fn latest_id(&self) -> Option<&str> {
        self.order.iter().rev().find(|id| self.slots.contains_key(*id)).map(String::as_str)
    }

    fn resolve_id(&self, id: &str) -> Option<String> {
        let trimmed = id.trim();
        if trimmed.is_empty() {
            return self.latest_id().map(ToString::to_string);
        }
        if self.slots.contains_key(trimmed) {
            Some(trimmed.to_string())
        } else {
            None
        }
    }

    fn insert(&mut self, pending: PendingRecord) -> usize {
        let existing_count = self.slots.len();
        let id = pending.id.clone();
        let window_id = pending.window_id;
        let window_title = pending.window_title.clone();
        self.slots.insert(
            id.clone(),
            SessionSlot {
                pending: Some(pending),
                recorder: None,
                window_id,
                window_title,
                used_window: window_id.is_some(),
            },
        );
        self.order.push(id);
        existing_count
    }

    fn remove(&mut self, id: &str) -> Option<SessionSlot> {
        self.order.retain(|item| item != id);
        self.slots.remove(id)
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordStatus {
    pub id: String,
    pub running: bool,
    pub paused: bool,
    pub auto_paused: bool,
    pub done: bool,
    pub ready: bool,
    pub audio_supported: bool,
    pub has_window: bool,
    pub window_id: Option<u64>,
    pub target_kind: String,
    pub window_title: String,
    pub elapsed_ms: u64,
    pub limit_ms: u64,
    pub width: u32,
    pub height: u32,
    pub frames: u32,
    pub message: String,
}

/// Checks that must pass before the shell hides the overlay.
pub fn plan(state: &AppState, x: f64, y: f64, width: f64, height: f64, format: &str) -> Result<RecordBox, String> {
    let _ = state;
    let area = box_of(x, y, width, height)?;
    if format == "mp4" && !record::ffmpeg_available() {
        return Err("没有找到 ffmpeg，请改用 GIF 或先安装 ffmpeg".into());
    }
    Ok(area)
}

pub fn place(state: &AppState, x: f64, y: f64, width: f64, height: f64) -> Result<RecordBox, String> {
    let (pending, _) = place_target(state, x, y, width, height, None, String::new(), None)?;
    Ok(RecordBox {
        x: pending.x,
        y: pending.y,
        width: pending.width,
        height: pending.height,
    })
}

pub fn place_target(
    state: &AppState,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    window_id: Option<u64>,
    window_title: String,
    window_crop: Option<(i32, i32, u32, u32)>,
) -> Result<(PendingRecord, usize), String> {
    let area = box_of(x, y, width, height)?;
    let window_id = window_id.filter(|&id| id > 0);
    let pending = PendingRecord {
        id: new_id(),
        x: area.x,
        y: area.y,
        width: area.width,
        height: area.height,
        region_box: area,
        window_id,
        window_title: if window_id.is_some() { window_title } else { String::new() },
        window_crop: if window_id.is_some() { window_crop } else { None },
    };
    let mut book = state.records.lock().map_err(err)?;
    let count = book.insert(pending.clone());
    Ok((pending, count))
}

pub fn clear_pending(state: &AppState) {
    if let Ok(mut book) = state.records.lock() {
        if let Some(id) = book.latest_id().map(ToString::to_string) {
            if book.slots.get(&id).is_some_and(|slot| slot.recorder.is_none()) {
                book.remove(&id);
            }
        }
    }
}

pub fn clear_by_id(state: &AppState, id: &str) {
    if let Ok(mut book) = state.records.lock() {
        if let Some(resolved) = book.resolve_id(id) {
            if book.slots.get(&resolved).is_some_and(|slot| slot.recorder.is_none()) {
                book.remove(&resolved);
            }
        }
    }
}

pub fn begin_by_id(
    state: &AppState,
    id: &str,
    format: &str,
    audio: &str,
    cursor: bool,
    lock_window: Option<bool>,
) -> Result<(String, bool, RecordBox), String> {
    let (resolved_id, pending) = {
        let mut book = state.records.lock().map_err(err)?;
        let resolved_id = book.resolve_id(id).ok_or("没有待开始的录制")?;
        let slot = book.slots.get_mut(&resolved_id).ok_or("没有待开始的录制")?;
        if slot.recorder.is_some() {
            return Err("该窗口已经有一段录制在进行".into());
        }
        let pending = slot.pending.take().ok_or("没有待开始的录制")?;
        (resolved_id, pending)
    };

    if format == "mp4" && !record::ffmpeg_available() {
        if let Ok(mut book) = state.records.lock() {
            if let Some(slot) = book.slots.get_mut(&resolved_id) {
                slot.pending = Some(pending);
            }
        }
        return Err("没有找到 ffmpeg，请改用 GIF 或先安装 ffmpeg".into());
    }

    let area = RecordBox {
        x: pending.x,
        y: pending.y,
        width: pending.width,
        height: pending.height,
    };
    let use_window = lock_window.unwrap_or(true) && pending.window_id.is_some();
    let target = if use_window {
        let win_id = pending.window_id.unwrap_or(0);
        let crop = pending.window_crop.and_then(|(cx, cy, cw, ch)| {
            if cw > 0 && ch > 0 {
                Some(LiveCrop { x: cx, y: cy, width: cw, height: ch })
            } else {
                None
            }
        });
        RecordTarget::Window {
            id: win_id,
            crop,
            width: pending.width,
            height: pending.height,
        }
    } else {
        RecordTarget::Region {
            x: pending.x,
            y: pending.y,
            width: pending.width,
            height: pending.height,
        }
    };

    match record::start_target(target, format, audio, cursor) {
        Ok(recorder) => {
            let mut book = state.records.lock().map_err(err)?;
            let Some(slot) = book.slots.get_mut(&resolved_id) else {
                drop(recorder);
                return Err("录制会话已关闭".into());
            };
            slot.used_window = use_window;
            slot.recorder = Some(recorder);
            Ok((resolved_id, use_window, area))
        }
        Err(error) => {
            if let Ok(mut book) = state.records.lock() {
                if let Some(slot) = book.slots.get_mut(&resolved_id) {
                    slot.pending = Some(pending);
                }
            }
            Err(error)
        }
    }
}

pub fn set_paused(state: &AppState, paused: bool) -> Result<(), String> {
    set_paused_by_id(state, "", paused)
}

pub fn set_paused_by_id(state: &AppState, id: &str, paused: bool) -> Result<(), String> {
    let book = state.records.lock().map_err(err)?;
    let resolved = book.resolve_id(id).ok_or("没有正在进行的录制")?;
    let recorder = book
        .slots
        .get(&resolved)
        .and_then(|slot| slot.recorder.as_ref())
        .ok_or("没有正在进行的录制")?;
    record::set_paused(recorder, paused);
    Ok(())
}

fn box_of(x: f64, y: f64, width: f64, height: f64) -> Result<RecordBox, String> {
    let x = x.round() as i32;
    let y = y.round() as i32;
    let width = width.round().max(1.0) as u32;
    let height = height.round().max(1.0) as u32;
    if width < 8 || height < 8 {
        return Err("录制选区太小".into());
    }
    Ok(RecordBox { x, y, width, height })
}

pub fn take_by_id(state: &AppState, id: &str) -> Result<(Option<Recorder>, Option<String>), String> {
    let mut book = state.records.lock().map_err(err)?;
    let Some(resolved) = book.resolve_id(id) else {
        return Ok((None, None));
    };
    let recorder = book.remove(&resolved).and_then(|slot| slot.recorder);
    Ok((recorder, Some(resolved)))
}

pub fn cancel_running(state: &AppState) {
    if let Ok(mut book) = state.records.lock() {
        let ids: Vec<String> = book.order.clone();
        for id in ids {
            if let Some(mut slot) = book.remove(&id) {
                if let Some(mut recorder) = slot.recorder.take() {
                    record::cancel(&mut recorder);
                }
            }
        }
    }
}

pub fn finish(recorder: &mut Recorder) -> Result<PathBuf, String> {
    record::finish(recorder)
}

pub fn status(state: &AppState) -> Result<RecordStatus, String> {
    status_by_id(state, "")
}

pub fn status_by_id(state: &AppState, id: &str) -> Result<RecordStatus, String> {
    let book = state.records.lock().map_err(err)?;
    let Some(resolved) = book.resolve_id(id) else {
        return Ok(empty_status());
    };
    let Some(slot) = book.slots.get(&resolved) else {
        return Ok(empty_status());
    };
    if let Some(recorder) = slot.recorder.as_ref() {
        let done = recorder.is_done();
        let auto_paused = recorder.is_auto_paused();
        return Ok(RecordStatus {
            id: resolved,
            running: !done,
            paused: recorder.is_paused(),
            auto_paused,
            done,
            ready: false,
            audio_supported: record::audio_supported(),
            has_window: slot.window_id.is_some(),
            window_id: slot.window_id,
            target_kind: if slot.used_window { "window" } else { "region" }.into(),
            window_title: slot.window_title.clone(),
            elapsed_ms: recorder.elapsed_ms(),
            limit_ms: record::limit_ms(),
            width: recorder.width(),
            height: recorder.height(),
            frames: recorder.frame_count(),
            message: recorder.message(),
        });
    }
    if let Some(pending) = slot.pending.as_ref() {
        return Ok(RecordStatus {
            id: resolved,
            running: false,
            paused: false,
            auto_paused: false,
            done: false,
            ready: true,
            audio_supported: record::audio_supported(),
            has_window: pending.window_id.is_some(),
            window_id: pending.window_id,
            target_kind: if pending.window_id.is_some() { "window" } else { "region" }.into(),
            window_title: pending.window_title.clone(),
            elapsed_ms: 0,
            limit_ms: record::limit_ms(),
            width: pending.width,
            height: pending.height,
            frames: 0,
            message: String::new(),
        });
    }
    Ok(empty_status())
}

fn empty_status() -> RecordStatus {
    RecordStatus {
        id: String::new(),
        running: false,
        paused: false,
        auto_paused: false,
        done: false,
        ready: false,
        audio_supported: record::audio_supported(),
        has_window: false,
        window_id: None,
        target_kind: "region".into(),
        window_title: String::new(),
        elapsed_ms: 0,
        limit_ms: record::limit_ms(),
        width: 0,
        height: 0,
        frames: 0,
        message: String::new(),
    }
}

pub fn ffmpeg_available() -> bool {
    record::ffmpeg_available()
}

pub fn select_window_by_id(
    state: &AppState,
    id: &str,
    window_id: Option<u64>,
    window_title: String,
    width: Option<u32>,
    height: Option<u32>,
) -> Result<(RecordStatus, RecordBox), String> {
    let resolved_id = {
        let mut book = state.records.lock().map_err(err)?;
        let resolved_id = book.resolve_id(id).ok_or("没有待开始的录制")?;
        let slot = book.slots.get_mut(&resolved_id).ok_or("没有待开始的录制")?;
        if slot.recorder.is_some() {
            return Err("录制进行中不能切换目标窗口".into());
        }
        let pending = slot.pending.as_mut().ok_or("没有待开始的录制")?;
        if let Some(wid) = window_id.filter(|&v| v > 0) {
            pending.window_id = Some(wid);
            pending.window_title = window_title.clone();
            pending.window_crop = None;
            if let (Some(w), Some(h)) = (width, height) {
                if w >= 8 && h >= 8 {
                    pending.width = w;
                    pending.height = h;
                }
            }
            slot.window_id = Some(wid);
            slot.window_title = window_title;
            slot.used_window = true;
        } else {
            pending.window_id = None;
            pending.window_title.clear();
            pending.window_crop = None;
            pending.x = pending.region_box.x;
            pending.y = pending.region_box.y;
            pending.width = pending.region_box.width;
            pending.height = pending.region_box.height;
            slot.window_id = None;
            slot.window_title.clear();
            slot.used_window = false;
        }
        resolved_id
    };
    let box_rect = {
        let book = state.records.lock().map_err(err)?;
        book.slots
            .get(&resolved_id)
            .and_then(|slot| slot.pending.as_ref())
            .map(|pending| pending.region_box)
            .ok_or("没有待开始的录制")?
    };
    let status = status_by_id(state, &resolved_id)?;
    Ok((status, box_rect))
}

#[cfg(test)]
mod tests {
    use super::{clear_by_id, clear_pending, place, place_target, plan, status_by_id, take_by_id};
    use crate::record;
    use crate::settings::Settings;
    use crate::state::AppState;

    fn state() -> AppState {
        AppState::new(Settings::default())
    }

    #[test]
    fn place_keeps_the_box_ready_without_starting() {
        let state = state();
        let area = place(&state, 1.2, 3.8, 20.2, 30.4).unwrap();
        assert_eq!((area.x, area.y, area.width, area.height), (1, 4, 20, 30));
        let status = super::status(&state).unwrap();
        assert!(status.ready);
        assert!(!status.running);
        assert_eq!((status.width, status.height), (20, 30));
        clear_pending(&state);
        assert!(!super::status(&state).unwrap().ready);
    }

    #[test]
    fn two_windows_from_same_app_coexist_independently() {
        let state = state();
        let (first, c1) = place_target(
            &state,
            10.0,
            20.0,
            800.0,
            600.0,
            Some(101),
            "Chrome - Window A".into(),
            None,
        )
        .unwrap();
        let (second, c2) = place_target(
            &state,
            120.0,
            140.0,
            640.0,
            480.0,
            Some(202),
            "Chrome - Window B".into(),
            Some((10, 20, 300, 200)),
        )
        .unwrap();
        assert_eq!(c1, 0);
        assert_eq!(c2, 1);
        assert_ne!(first.id, second.id);

        let s1 = status_by_id(&state, &first.id).unwrap();
        let s2 = status_by_id(&state, &second.id).unwrap();
        assert!(s1.ready && s1.has_window);
        assert_eq!(s1.window_title, "Chrome - Window A");
        assert_eq!(s1.target_kind, "window");
        assert!(s2.ready && s2.has_window);
        assert_eq!(s2.window_title, "Chrome - Window B");

        clear_by_id(&state, &first.id);
        assert!(!status_by_id(&state, &first.id).unwrap().ready);
        assert!(status_by_id(&state, &second.id).unwrap().ready);

        let (_, removed_id) = take_by_id(&state, &second.id).unwrap();
        assert_eq!(removed_id.as_deref(), Some(second.id.as_str()));
        assert!(!status_by_id(&state, &second.id).unwrap().ready);
    }

    #[test]
    fn plan_rounds_the_box_and_rejects_a_tiny_one() {
        assert_eq!(plan(&state(), 1.6, -0.2, 7.4, 100.0, "gif").unwrap_err(), "录制选区太小");
        let area = plan(&state(), 1.6, -0.2, 8.2, 9.0, "gif").unwrap();
        assert_eq!((area.x, area.y, area.width, area.height), (2, 0, 8, 9));
    }

    #[test]
    fn select_window_updates_pending_target_and_restores_region() {
        let state = state();
        let (pending, _) = place_target(&state, 40.0, 50.0, 640.0, 480.0, None, String::new(), None).unwrap();
        let (win_status, rect) = super::select_window_by_id(
            &state,
            &pending.id,
            Some(999),
            "Antigravity · Main".into(),
            Some(1400),
            Some(900),
        )
        .unwrap();
        assert_eq!((rect.x, rect.y, rect.width, rect.height), (40, 50, 640, 480));
        assert_eq!(win_status.window_id, Some(999));
        assert_eq!(win_status.window_title, "Antigravity · Main");
        assert_eq!((win_status.width, win_status.height), (1400, 900));
        assert_eq!(win_status.target_kind, "window");

        let (reg_status, _) = super::select_window_by_id(&state, &pending.id, None, String::new(), None, None).unwrap();
        assert_eq!(reg_status.window_id, None);
        assert_eq!(reg_status.target_kind, "region");
        assert_eq!((reg_status.width, reg_status.height), (640, 480));
    }

    #[test]
    fn mp4_requires_ffmpeg_before_anything_is_hidden() {
        let result = plan(&state(), 0.0, 0.0, 32.0, 32.0, "mp4");
        if record::ffmpeg_available() {
            assert!(result.is_ok());
        } else {
            assert_eq!(result.unwrap_err(), "没有找到 ffmpeg，请改用 GIF 或先安装 ffmpeg");
        }
    }
}
