use std::sync::atomic::AtomicBool;
use std::sync::Mutex;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenFileResult {
    pub name: String,
    pub path: String,
    pub ext: String,
    pub base64: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveFileResult {
    pub canceled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_path: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardImageResult {
    pub base64: String,
    pub mime: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

pub struct AppState {
    pub pending_files: Mutex<Vec<OpenFileResult>>,
    pub is_renderer_ready: AtomicBool,
    pub last_maximized: AtomicBool,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            pending_files: Mutex::new(Vec::new()),
            is_renderer_ready: AtomicBool::new(false),
            last_maximized: AtomicBool::new(false),
        }
    }
}
