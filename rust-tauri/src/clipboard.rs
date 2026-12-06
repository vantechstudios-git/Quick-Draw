use std::fs;
use std::path::Path;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use image::codecs::png::PngEncoder;
use image::{ExtendedColorType, ImageEncoder};

use crate::models::ClipboardImageResult;

fn mime_for_ext(ext: &str) -> Option<&'static str> {
    match ext {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "webp" => Some("image/webp"),
        "bmp" => Some("image/bmp"),
        "gif" => Some("image/gif"),
        "svg" => Some("image/svg+xml"),
        "ico" => Some("image/x-icon"),
        "avif" => Some("image/avif"),
        _ => None,
    }
}

fn try_read_clipboard_image_path(raw_path: &str) -> Option<ClipboardImageResult> {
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

    let mime = mime_for_ext(&ext)?;
    let bytes = fs::read(path).ok()?;
    let name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("Zwischenablage.png")
        .to_string();

    Some(ClipboardImageResult {
        base64: STANDARD.encode(&bytes),
        mime: mime.to_string(),
        name: Some(name),
    })
}

#[cfg(target_os = "windows")]
fn read_windows_clipboard_file_paths() -> Vec<String> {
    use windows_sys::Win32::Foundation::HGLOBAL;
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, GetClipboardData, OpenClipboard, RegisterClipboardFormatW,
    };
    use windows_sys::Win32::System::Memory::{GlobalLock, GlobalSize, GlobalUnlock};
    use windows_sys::Win32::UI::Shell::{DragQueryFileW, HDROP};

    const CF_HDROP: u32 = 15;

    struct ClipboardGuard;
    impl Drop for ClipboardGuard {
        fn drop(&mut self) {
            unsafe {
                CloseClipboard();
            }
        }
    }

    let mut paths = Vec::new();
    unsafe {
        if OpenClipboard(std::ptr::null_mut()) == 0 {
            return paths;
        }
        let _guard = ClipboardGuard;

        // 1. Explorer FileNameW format
        let fmt_name: Vec<u16> = "FileNameW\0".encode_utf16().collect();
        let filename_w_fmt = RegisterClipboardFormatW(fmt_name.as_ptr());
        if filename_w_fmt != 0 {
            let handle = GetClipboardData(filename_w_fmt);
            if !handle.is_null() {
                let hmem = handle as HGLOBAL;
                let byte_size = GlobalSize(hmem);
                let ptr = GlobalLock(hmem) as *const u16;
                if !ptr.is_null() && byte_size >= 2 {
                    let units = std::slice::from_raw_parts(ptr, byte_size / 2);
                    let end = units.iter().position(|&c| c == 0).unwrap_or(units.len());
                    let decoded = String::from_utf16_lossy(&units[..end]);
                    if !decoded.is_empty() {
                        paths.push(decoded);
                    }
                    GlobalUnlock(hmem);
                }
            }
        }

        // 2. CF_HDROP (standard Windows Shell drop list)
        let hdrop_handle = GetClipboardData(CF_HDROP);
        if !hdrop_handle.is_null() {
            let hdrop = hdrop_handle as HDROP;
            let count = DragQueryFileW(hdrop, 0xFFFF_FFFF, std::ptr::null_mut(), 0);
            for i in 0..count {
                let len = DragQueryFileW(hdrop, i, std::ptr::null_mut(), 0);
                if len > 0 {
                    let mut buf = vec![0u16; (len + 1) as usize];
                    DragQueryFileW(hdrop, i, buf.as_mut_ptr(), len + 1);
                    let s = String::from_utf16_lossy(&buf[..len as usize]);
                    if !s.is_empty() {
                        paths.push(s);
                    }
                }
            }
        }
    }
    paths
}

#[cfg(not(target_os = "windows"))]
fn read_windows_clipboard_file_paths() -> Vec<String> {
    Vec::new()
}

fn read_clipboard_image_sync() -> Option<ClipboardImageResult> {
    // 1. Explorer copied files (native Win32 CF_HDROP / FileNameW)
    for path in read_windows_clipboard_file_paths() {
        if let Some(res) = try_read_clipboard_image_path(&path) {
            return Some(res);
        }
    }

    // 2. Text / URI file list fallback (macOS / Linux / file:// clipboard)
    if let Ok(mut cb) = arboard::Clipboard::new() {
        if let Ok(text) = cb.get_text() {
            for line in text.lines() {
                let trimmed = line.trim();
                if let Some(stripped) = trimmed.strip_prefix("file://") {
                    #[cfg(target_os = "windows")]
                    let path_candidate = stripped.trim_start_matches('/').to_string();
                    #[cfg(not(target_os = "windows"))]
                    let path_candidate = format!("/{}", stripped.trim_start_matches('/'));
                    if let Some(res) = try_read_clipboard_image_path(&path_candidate) {
                        return Some(res);
                    }
                }
            }
        }

        // 3. Native bitmap image in clipboard -> PNG base64
        if let Ok(img) = cb.get_image() {
            let expected = img.width.saturating_mul(img.height).saturating_mul(4);
            if img.width > 0 && img.height > 0 && img.bytes.len() >= expected {
                let mut png_bytes = Vec::new();
                let encoder = PngEncoder::new(&mut png_bytes);
                if encoder
                    .write_image(
                        &img.bytes[..expected],
                        img.width as u32,
                        img.height as u32,
                        ExtendedColorType::Rgba8,
                    )
                    .is_ok()
                {
                    return Some(ClipboardImageResult {
                        base64: STANDARD.encode(&png_bytes),
                        mime: "image/png".to_string(),
                        name: Some("Zwischenablage.png".to_string()),
                    });
                }
            }
        }
    }

    None
}

#[tauri::command]
pub async fn clipboard_read_image() -> Option<ClipboardImageResult> {
    tauri::async_runtime::spawn_blocking(read_clipboard_image_sync)
        .await
        .ok()
        .flatten()
}
