//! No shared-buffer handoff. macOS and other platforms keep the existing
//! `preview_rgba` reply. This file is `preview_buffer` outside Windows.

use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use tauri::WebviewWindow;

pub fn post(_window: &WebviewWindow, _path: &str, _slot: usize, _generation: u64) {}

pub fn post_live(
    _window: &WebviewWindow,
    _id: &str,
    _image: &Arc<image::RgbaImage>,
    _seq: u64,
    _posting: Arc<AtomicBool>,
) -> bool {
    false
}
