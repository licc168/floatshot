pub use shotlet_core::{capture, history, ocr, pin_session, record, scroll, settings, state, util};

#[cfg(target_os = "macos")]
mod hotkey_mac;
#[cfg(windows)]
mod preview_buffer;
#[cfg(not(windows))]
#[path = "preview_buffer_noop.rs"]
mod preview_buffer;
mod ai;
mod commands;
mod ui;
mod update;

use tauri::{Manager, RunEvent, WindowEvent};
use tauri_plugin_global_shortcut::ShortcutState;

use crate::state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    let state = match event.state() {
                        ShortcutState::Pressed => ShortcutState::Pressed,
                        ShortcutState::Released => ShortcutState::Released,
                    };
                    commands::on_shortcut(app, shortcut, state);
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            commands::trace_mark,
            commands::start_capture,
            commands::overlay_ready,
            commands::set_overlay_follow,
            commands::aim_overlay,
            commands::copy_capture_region,
            commands::remember_capture_region,
            commands::current_capture,
            commands::cancel_capture,
            commands::open_history,
            commands::open_settings,
            commands::home_ready,
            commands::get_settings,
            commands::save_settings,
            commands::ai_test,
            commands::ai_models,
            commands::ai_translate,
            commands::ai_see,
            commands::list_history,
            commands::commit_history,
            commands::commit_history_raw,
            commands::update_history,
            commands::update_history_raw,
            commands::set_favorite,
            commands::set_tags,
            commands::rename_capture,
            commands::delete_captures,
            commands::restore_captures,
            commands::purge_deleted,
            commands::export_captures,
            commands::copy_file,
            commands::write_png_base64,
            commands::write_png_raw,
            commands::quick_save_png_raw,
            commands::copy_png_base64,
            commands::copy_png_raw,
            commands::copy_annotated,
            commands::copy_annotated_raw,
            commands::pin_file,
            commands::pin_clipboard,
            commands::preview_window_theme,
            commands::pin_png_base64,
            commands::pin_capture_region,
            commands::pin_live_region,
            commands::pin_live_info,
            commands::pin_live_set_paused,
            commands::pin_live_set_fps,
            commands::pin_live_set_topmost,
            commands::pin_live_set_all_workspaces,
            commands::list_open_windows,
            commands::pin_live_set_window,
            commands::pin_annotated,
            commands::pin_history,
            commands::pin_path,
            commands::pin_pixels,
            commands::copy_pin,
            commands::pin_ready,
            commands::pin_standby,
            commands::pin_zoom,
            commands::pin_resize_begin,
            commands::pin_resize_step,
            commands::pin_resize_end,
            commands::close_all_pins,
            commands::edit_pin,
            commands::save_pin,
            commands::show_preview_card_raw,
            commands::current_preview,
            commands::preview_card_png,
            commands::hide_preview_card,
            commands::edit_preview_card,
            commands::pin_preview_card,
            commands::save_preview_card,
            commands::read_image_bytes,
            commands::preview_rgba,
            commands::ocr_png_base64,
            commands::ocr_png_raw,
            commands::ocr_lines_raw,
            commands::open_editor_record,
            commands::current_editor,
            commands::scroll_capture,
            commands::scroll_finish,
            commands::scroll_cancel,
            commands::scroll_progress,
            commands::set_scroll_auto,
            commands::ffmpeg_available,
            commands::open_recording,
            commands::begin_recording,
            commands::set_recording_paused,
            commands::recording_status,
            commands::select_recording_window,
            commands::stop_recording,
            commands::storage_dir,
            commands::reveal_path,
            update::app_version,
            update::check_for_update,
            update::download_update,
            update::open_release_page,
        ])
        .setup(|app| {
            let data = app.path().app_data_dir().unwrap_or_else(|_| {
                dirs::data_dir().unwrap_or_else(std::env::temp_dir).join("shotlet")
            });
            let _ = std::fs::create_dir_all(&data);
            shotlet_core::library::set_trace_file(data.join("shotlet.log"));
            let preferences = settings::load(&data);
            if let Err(error) = app
                .asset_protocol_scope()
                .allow_directory(settings::storage_root(&data, &preferences), true)
            {
                eprintln!("asset scope: {error}");
            }
            app.manage(AppState::new(preferences.clone()));
            if let Some(main_win) = app.get_webview_window("main") {
                let _ = main_win.set_decorations(false);
                ui::apply_window_chrome(&main_win, &preferences.theme, true);
            }
            if let Err(error) = ui::install_tray(app.handle()) {
                eprintln!("tray: {error}");
            }
            shotlet_core::capture_session::prepare_access();
            commands::shortcut_log(app.handle(), "setup complete");
            ui::begin_follow(app.handle());
            ui::schedule_startup_reveal(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| {
            match event {
                WindowEvent::Focused(true) if window.label() == "scroll-hud" => {
                    if let Some(hud) = window.get_webview_window("scroll-hud") {
                        ui::repin_scroll_hud(&hud);
                    }
                }
                WindowEvent::CloseRequested { api, .. } if window.label() == "main" => {
                    api.prevent_close();
                    ui::note_home_dismissed();
                    let _ = window.hide();
                }
                WindowEvent::Focused(true) if window.label() == "main" => {
                    ui::hide_home_if_dismissed(window);
                    #[cfg(target_os = "macos")]
                    crate::hotkey_mac::check_secure_input(window.app_handle());
                }
                WindowEvent::Destroyed if window.label() == "recorder" || window.label().starts_with("recorder-") => {
                    let app = window.app_handle().clone();
                    let id = window.label().strip_prefix("recorder-").unwrap_or("").to_string();
                    tauri::async_runtime::spawn(async move {
                        let _ = commands::stop_recording_by_id(app, id).await;
                    });
                }
                WindowEvent::Destroyed if window.label().starts_with("pin-") => {
                    if let Some(state) = window.try_state::<AppState>() {
                        pin_session::forget(state.inner(), window.label());
                    }
                }
                _ => {}
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building Shotlet")
        .run(|app, event| {
            if let RunEvent::Ready = event {
                // Carbon hotkeys registered before NSApp is running come back as success
                // and then get dropped. Register only once the event loop is up.
                commands::register_shortcuts_when_ready(app);
            }
        });
}
