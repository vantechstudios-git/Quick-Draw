use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use rfd::AsyncFileDialog;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::models::{AppState, OpenFileResult, SaveFileResult};

const ALLOWED_EXTS: &[&str] = &[
    "png", "jpg", "jpeg", "webp", "bmp", "gif", "svg", "ico", "avif", "qdproj",
];

pub fn try_read_file_payload(raw_path: &str) -> Option<OpenFileResult> {
    let clean = raw_path
        .trim_matches('"')
        .replace('\0', "")
        .trim()
        .to_string();
    if clean.is_empty() {
        return None;
    }

    let path = Path::new(&clean);
    let meta = fs::metadata(path).ok()?;
    if !meta.is_file() {
        return None;
    }

    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase())?;

    if !ALLOWED_EXTS.contains(&ext.as_str()) {
        return None;
    }

    let bytes = fs::read(path).ok()?;
    let name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("image")
        .to_string();

    Some(OpenFileResult {
        name,
        path: clean,
        ext,
        base64: STANDARD.encode(&bytes),
    })
}

pub fn extract_files_from_args(args: &[String], working_dir: Option<&str>) -> Vec<OpenFileResult> {
    let mut files = Vec::new();
    for arg in args {
        let trimmed = arg.trim_matches('"').trim();
        if trimmed.is_empty() || trimmed.starts_with('-') {
            continue;
        }
        let lower = trimmed.to_ascii_lowercase();
        if trimmed == "."
            || lower == "electron"
            || lower.ends_with(".exe")
            || lower.ends_with("main.cjs")
        {
            continue;
        }

        let resolved: PathBuf = {
            let p = Path::new(trimmed);
            if p.is_absolute() {
                p.to_path_buf()
            } else if let Some(wd) = working_dir {
                Path::new(wd).join(p)
            } else {
                std::env::current_dir()
                    .map(|cwd| cwd.join(p))
                    .unwrap_or_else(|_| p.to_path_buf())
            }
        };

        if let Some(payload) = try_read_file_payload(&resolved.to_string_lossy()) {
            files.push(payload);
        }
    }
    files
}

pub fn send_or_queue_file(app: &AppHandle, payload: OpenFileResult) {
    let state = app.state::<AppState>();
    let ready = state.is_renderer_ready.load(Ordering::SeqCst);
    if ready && app.get_webview_window("main").is_some() {
        let _ = app.emit("app:open-file", payload);
    } else if let Ok(mut queue) = state.pending_files.lock() {
        queue.push(payload);
    }
}

#[tauri::command]
pub fn app_get_pending_open_files(state: State<'_, AppState>) -> Vec<OpenFileResult> {
    match state.pending_files.lock() {
        Ok(mut queue) => std::mem::take(&mut *queue),
        Err(_) => Vec::new(),
    }
}

#[tauri::command]
pub fn app_renderer_ready(app: AppHandle, state: State<'_, AppState>) {
    state.is_renderer_ready.store(true, Ordering::SeqCst);
    let queued = match state.pending_files.lock() {
        Ok(mut queue) => std::mem::take(&mut *queue),
        Err(_) => Vec::new(),
    };
    if !queued.is_empty() && app.get_webview_window("main").is_some() {
        for item in queued {
            let _ = app.emit("app:open-file", item);
        }
    }
}

#[tauri::command]
pub async fn dialog_open_image() -> Option<OpenFileResult> {
    let picked = AsyncFileDialog::new()
        .set_title("Bild oder Quick Draw Projekt öffnen")
        .add_filter("Bilder & Quick Draw Projekte", ALLOWED_EXTS)
        .add_filter("Alle Dateien", &["*"])
        .pick_file()
        .await?;

    let path_str = picked.path().to_string_lossy().into_owned();
    try_read_file_payload(&path_str)
}

#[tauri::command]
pub async fn dialog_save_image(
    default_name: Option<String>,
    ext: Option<String>,
    base64: String,
) -> SaveFileResult {
    let ext_clean = ext
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("png")
        .to_ascii_lowercase();

    let file_name = default_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| format!("quick-draw-export.{ext_clean}"));

    let filter_label = format!("{} Datei", ext_clean.to_ascii_uppercase());

    let Some(picked) = AsyncFileDialog::new()
        .set_title("Bild speichern / exportieren")
        .set_file_name(&file_name)
        .add_filter(&filter_label, &[ext_clean.as_str()])
        .add_filter("Alle Dateien", &["*"])
        .save_file()
        .await
    else {
        return SaveFileResult {
            canceled: true,
            file_path: None,
        };
    };

    let Ok(bytes) = STANDARD.decode(base64.trim()) else {
        return SaveFileResult {
            canceled: true,
            file_path: None,
        };
    };

    if fs::write(picked.path(), &bytes).is_err() {
        return SaveFileResult {
            canceled: true,
            file_path: None,
        };
    }

    SaveFileResult {
        canceled: false,
        file_path: Some(picked.path().to_string_lossy().into_owned()),
    }
}
