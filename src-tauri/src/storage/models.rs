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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeetingNote {
    pub id: i64,
    pub title: String,
    pub transcript: String,
    pub transcript_segments: String,
    pub summary: String,
    pub note_content: String,
    pub note_blocks: String,
    pub action_items: String,
    pub duration_seconds: f64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewMeetingNote {
    pub title: String,
    pub transcript: String,
    pub transcript_segments: Option<String>,
    pub summary: Option<String>,
    pub note_content: Option<String>,
    pub note_blocks: Option<String>,
    pub action_items: Option<String>,
    pub duration_seconds: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentAction {
    pub id: i64,
    pub agent_name: String,
    pub level: String,
    pub action_type: String,
    pub title: String,
    pub preview: String,
    pub payload: String,
    pub status: String,
    pub result: Option<String>,
    pub created_at: String,
    pub resolved_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewAgentAction {
    pub agent_name: String,
    pub level: String,
    pub action_type: String,
    pub title: String,
    pub preview: Option<String>,
    pub payload: Option<String>,
}
