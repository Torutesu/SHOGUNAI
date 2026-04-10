use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Capture {
    pub id: i64,
    pub app_name: String,
    pub window_title: String,
    pub content: String,
    pub captured_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewCapture {
    pub app_name: String,
    pub window_title: String,
    pub content: String,
}
