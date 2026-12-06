use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow, Window};

use crate::models::AppState;

#[tauri::command]
pub fn window_minimize(window: WebviewWindow) {
    let _ = window.minimize();
}

#[tauri::command]
pub fn window_toggle_maximize(window: WebviewWindow, state: State<'_, AppState>) -> bool {
    let currently_max = window.is_maximized().unwrap_or(false);
    let next_max = !currently_max;

    if currently_max {
        let _ = window.unmaximize();
    } else {
        let _ = window.maximize();
    }

    if state.last_maximized.swap(next_max, Ordering::SeqCst) != next_max {
        let _ = window.emit("window:maximized-change", next_max);
    }

    next_max
}

#[tauri::command]
pub fn window_is_maximized(window: WebviewWindow) -> bool {
    window.is_maximized().unwrap_or(false)
}

#[tauri::command]
pub fn window_close(window: WebviewWindow) {
    let _ = window.close();
}

pub fn emit_maximized_if_changed(window: &Window) {
    let is_max = window.is_maximized().unwrap_or(false);
    let state = window.state::<AppState>();
    let prev = state.last_maximized.swap(is_max, Ordering::SeqCst);
    if prev != is_max {
        let _ = window.emit("window:maximized-change", is_max);
    }
}

pub fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        if window.is_minimized().unwrap_or(false) {
            let _ = window.unminimize();
        }
        let _ = window.show();
        let _ = window.set_focus();
    }
}
