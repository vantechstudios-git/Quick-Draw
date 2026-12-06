mod clipboard;
mod files;
mod models;
mod window_ctrl;

use std::sync::atomic::Ordering;
use tauri::{Manager, WindowEvent};

use models::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::default())
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            window_ctrl::focus_main_window(app);
            let extracted = files::extract_files_from_args(&args, Some(&cwd));
            for payload in extracted {
                files::send_or_queue_file(app, payload);
            }
        }))
        .setup(|app| {
            let args: Vec<String> = std::env::args().collect();
            let cwd = std::env::current_dir()
                .ok()
                .map(|p| p.to_string_lossy().into_owned());
            let initial_files = files::extract_files_from_args(&args, cwd.as_deref());
            for payload in initial_files {
                files::send_or_queue_file(app.handle(), payload);
            }
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::Resized(_) => {
                window_ctrl::emit_maximized_if_changed(window);
            }
            WindowEvent::Destroyed => {
                let state = window.state::<AppState>();
                state.is_renderer_ready.store(false, Ordering::SeqCst);
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            window_ctrl::window_minimize,
            window_ctrl::window_toggle_maximize,
            window_ctrl::window_is_maximized,
            window_ctrl::window_close,
            files::dialog_open_image,
            files::dialog_save_image,
            files::app_get_pending_open_files,
            files::app_renderer_ready,
            clipboard::clipboard_read_image,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Quick Draw Tauri application");
}
