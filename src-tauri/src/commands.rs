use crate::auth::{self, AuthManager, AuthState};
use crate::capture::CaptureEngine;
use crate::capture::audio::AudioEngine;
use crate::settings::{Settings, SettingsManager};
use crate::storage::models::Capture;
use crate::storage::Database;
use crate::sync::SyncEngine;
use std::sync::Arc;
use tauri::State;

pub struct AppState {
    pub db: Arc<Database>,
    pub capture_engine: Arc<CaptureEngine>,
    pub settings: Arc<SettingsManager>,
    pub sync_engine: Arc<SyncEngine>,
    pub auth: Arc<AuthManager>,
    pub audio_engine: Arc<AudioEngine>,
}

#[tauri::command]
pub fn search_captures(
    state: State<AppState>,
    query: String,
    limit: Option<i64>,
    offset: Option<i64>,
) -> Result<Vec<Capture>, String> {
    let limit = limit.unwrap_or(50);
    let offset = offset.unwrap_or(0);
    state
        .db
        .search(&query, limit, offset)
        .map_err(|e| format!("Search error: {}", e))
}

#[tauri::command]
pub fn get_recent_captures(
    state: State<AppState>,
    limit: Option<i64>,
    offset: Option<i64>,
) -> Result<Vec<Capture>, String> {
    let limit = limit.unwrap_or(50);
    let offset = offset.unwrap_or(0);
    state
        .db
        .get_recent(limit, offset)
        .map_err(|e| format!("Query error: {}", e))
}

#[tauri::command]
pub fn get_capture_status(state: State<AppState>) -> bool {
    state.capture_engine.is_running()
}

#[tauri::command]
pub fn toggle_capture(state: State<AppState>) -> bool {
    if state.capture_engine.is_running() {
        state.capture_engine.stop();
        false
    } else {
        state.capture_engine.start();
        true
    }
}

#[tauri::command]
pub fn get_capture_count(state: State<AppState>) -> Result<i64, String> {
    state
        .db
        .get_capture_count()
        .map_err(|e| format!("Count error: {}", e))
}

#[tauri::command]
pub fn check_accessibility() -> bool {
    crate::capture::accessibility::is_accessibility_trusted()
}

#[tauri::command]
pub fn check_screen_recording() -> bool {
    crate::capture::ocr::has_screen_recording_permission()
}

// Settings commands

#[tauri::command]
pub fn get_settings(state: State<AppState>) -> Settings {
    state.settings.get()
}

#[tauri::command]
pub fn update_settings(state: State<AppState>, settings: Settings) -> Result<(), String> {
    state.settings.update(settings)
}

#[tauri::command]
pub fn add_excluded_app(state: State<AppState>, app: String) -> Result<(), String> {
    state.settings.add_excluded_app(app)
}

#[tauri::command]
pub fn remove_excluded_app(state: State<AppState>, app: String) -> Result<(), String> {
    state.settings.remove_excluded_app(&app)
}

#[tauri::command]
pub fn set_api_key(
    state: State<AppState>,
    provider: String,
    key: String,
) -> Result<(), String> {
    state.settings.set_api_key(provider, key)
}

#[tauri::command]
pub fn remove_api_key(state: State<AppState>, provider: String) -> Result<(), String> {
    state.settings.remove_api_key(&provider)
}

// Capture detail commands

#[tauri::command]
pub fn get_capture_by_id(
    state: State<AppState>,
    id: i64,
) -> Result<Option<crate::storage::models::Capture>, String> {
    state
        .db
        .get_capture_by_id(id)
        .map_err(|e| format!("Query error: {}", e))
}

#[tauri::command]
pub fn delete_capture(state: State<AppState>, id: i64) -> Result<bool, String> {
    state
        .db
        .delete_capture(id)
        .map_err(|e| format!("Delete error: {}", e))
}

#[tauri::command]
pub fn get_distinct_apps(state: State<AppState>) -> Result<Vec<String>, String> {
    state
        .db
        .get_distinct_apps()
        .map_err(|e| format!("Query error: {}", e))
}

#[tauri::command]
pub fn cleanup_old_captures(state: State<AppState>) -> Result<usize, String> {
    let settings = state.settings.get();
    match settings.data_retention_days {
        Some(days) if days > 0 => state
            .db
            .delete_older_than(days)
            .map_err(|e| format!("Cleanup error: {}", e)),
        _ => Ok(0),
    }
}

// Data export

#[tauri::command]
pub fn export_data(state: State<AppState>, path: String) -> Result<usize, String> {
    let captures = state
        .db
        .get_recent(100000, 0)
        .map_err(|e| format!("Export error: {}", e))?;

    let json = serde_json::to_string_pretty(&captures)
        .map_err(|e| format!("Serialize error: {}", e))?;

    std::fs::write(&path, json).map_err(|e| format!("Write error: {}", e))?;
    Ok(captures.len())
}

// Search with filters

#[tauri::command]
pub fn search_captures_filtered(
    state: State<AppState>,
    query: String,
    app_filter: Option<String>,
    date_from: Option<String>,
    date_to: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<Capture>, String> {
    let limit = limit.unwrap_or(50);

    // If no query, get recent with filters
    if query.trim().is_empty() {
        return state
            .db
            .get_recent(limit, 0)
            .map_err(|e| format!("Query error: {}", e));
    }

    let mut results = state
        .db
        .search(&query, limit * 2, 0) // Over-fetch for filtering
        .map_err(|e| format!("Search error: {}", e))?;

    // Apply filters
    if let Some(app) = &app_filter {
        results.retain(|c| c.app_name.contains(app));
    }
    if let Some(from) = &date_from {
        results.retain(|c| c.captured_at >= *from);
    }
    if let Some(to) = &date_to {
        results.retain(|c| c.captured_at <= *to);
    }

    results.truncate(limit as usize);
    Ok(results)
}

// Sync commands

#[tauri::command]
pub fn start_sync(state: State<AppState>, api_url: String, auth_token: String) -> bool {
    if state.sync_engine.is_running() {
        return true;
    }
    state.sync_engine.start(api_url, auth_token);
    true
}

#[tauri::command]
pub fn stop_sync(state: State<AppState>) {
    state.sync_engine.stop();
}

#[tauri::command]
pub fn get_sync_status(state: State<AppState>) -> bool {
    state.sync_engine.is_running()
}

// Auth commands

#[tauri::command]
pub fn configure_auth(
    state: State<AppState>,
    supabase_url: String,
    supabase_anon_key: String,
) {
    state.auth.configure(supabase_url, supabase_anon_key);
}

#[tauri::command]
pub fn get_auth_state(state: State<AppState>) -> AuthState {
    state.auth.get_state()
}

#[tauri::command]
pub fn get_access_token(state: State<AppState>) -> Result<String, String> {
    state
        .auth
        .get_valid_token()
        .ok_or_else(|| "No valid token available".to_string())
}

#[tauri::command]
pub fn sign_in(
    state: State<AppState>,
    email: String,
    password: String,
) -> Result<AuthState, String> {
    let (url, key) = state.auth.get_supabase_config();
    let session = auth::sign_in_with_password(&url, &key, &email, &password)?;
    state.auth.set_session(session);

    // Auto-start sync after login
    if let Some(token) = state.auth.get_access_token() {
        let api_url = std::env::var("API_URL").unwrap_or_else(|_| "https://api.syogun.com".into());
        state.sync_engine.start(api_url, token);
    }

    Ok(state.auth.get_state())
}

#[tauri::command]
pub fn sign_up(
    state: State<AppState>,
    email: String,
    password: String,
) -> Result<AuthState, String> {
    let (url, key) = state.auth.get_supabase_config();
    let session = auth::sign_up_with_password(&url, &key, &email, &password)?;
    state.auth.set_session(session);
    Ok(state.auth.get_state())
}

#[tauri::command]
pub fn sign_out(state: State<AppState>) {
    state.sync_engine.stop();
    state.auth.clear_session();
}

#[tauri::command]
pub fn get_google_oauth_url(state: State<AppState>) -> Result<String, String> {
    let (url, key) = state.auth.get_supabase_config();
    auth::get_google_oauth_url(&url, &key)
}

#[tauri::command]
pub fn handle_oauth_callback(
    state: State<AppState>,
    access_token: String,
    refresh_token: String,
) -> Result<AuthState, String> {
    let (url, key) = state.auth.get_supabase_config();
    let session =
        auth::set_session_from_tokens(&access_token, &refresh_token, &url, &key)?;
    state.auth.set_session(session);

    // Auto-start sync
    if let Some(token) = state.auth.get_access_token() {
        let api_url =
            std::env::var("API_URL").unwrap_or_else(|_| "https://api.syogun.com".into());
        state.sync_engine.start(api_url, token);
    }

    Ok(state.auth.get_state())
}

#[tauri::command]
pub fn try_restore_session(state: State<AppState>) -> AuthState {
    if state.auth.try_restore() {
        // Auto-start sync
        if let Some(token) = state.auth.get_access_token() {
            let api_url =
                std::env::var("API_URL").unwrap_or_else(|_| "https://api.syogun.com".into());
            state.sync_engine.start(api_url, token);
        }
    }
    state.auth.get_state()
}

// Knowledge Graph commands

#[tauri::command]
pub fn get_knowledge_stats(
    state: State<AppState>,
) -> Result<serde_json::Value, String> {
    let (total, people, projects) = state
        .db
        .get_knowledge_stats()
        .map_err(|e| format!("Stats error: {}", e))?;
    let capture_count = state
        .db
        .get_capture_count()
        .map_err(|e| format!("Count error: {}", e))?;
    Ok(serde_json::json!({
        "total_memories": capture_count,
        "total_nodes": total,
        "people": people,
        "projects": projects
    }))
}

#[tauri::command]
pub fn get_knowledge_nodes(
    state: State<AppState>,
    node_type: Option<String>,
    limit: Option<i64>,
) -> Result<serde_json::Value, String> {
    let limit = limit.unwrap_or(50);
    let nodes = state
        .db
        .get_knowledge_nodes(node_type.as_deref(), limit)
        .map_err(|e| format!("Nodes error: {}", e))?;
    let result: Vec<serde_json::Value> = nodes
        .into_iter()
        .map(|(id, ntype, name, count, last_seen)| {
            serde_json::json!({ "id": id, "type": ntype, "name": name, "mention_count": count, "last_seen_at": last_seen })
        })
        .collect();
    Ok(serde_json::json!({ "nodes": result }))
}

#[tauri::command]
pub fn start_focus_session(
    state: State<AppState>,
    task_name: String,
    context_note: Option<String>,
) -> Result<i64, String> {
    state.db.start_focus_session(&task_name, context_note.as_deref())
        .map_err(|e| format!("Focus error: {}", e))
}

#[tauri::command]
pub fn complete_focus_session(state: State<AppState>, id: i64) -> Result<(), String> {
    state.db.complete_focus_session(id)
        .map_err(|e| format!("Focus error: {}", e))
}

// Meeting recording commands — delegates to AudioEngine

#[tauri::command]
pub fn start_meeting_recording(state: State<AppState>) -> Result<(), String> {
    log::info!("Meeting recording requested");
    state.audio_engine.start_recording()
}

#[tauri::command]
pub fn stop_meeting_recording(state: State<AppState>) -> Result<serde_json::Value, String> {
    let transcript = state.audio_engine.stop_recording()?;
    Ok(serde_json::json!({
        "transcript": transcript.text,
        "summary": format!("Meeting duration: {:.0}s", transcript.duration_seconds),
        "segments": transcript.segments,
    }))
}

#[tauri::command]
pub fn get_meeting_status(state: State<AppState>) -> serde_json::Value {
    serde_json::json!({
        "meeting_detected": state.audio_engine.is_meeting_detected(),
        "recording": state.audio_engine.is_recording(),
    })
}
