use crate::auth::{self, AuthManager, AuthState};
use crate::capture::CaptureEngine;
use crate::capture::audio::AudioEngine;
use crate::settings::{Settings, SettingsManager};
use crate::storage::archive::ArchiveManager;
use crate::storage::memory_cache::MemoryCache;
use crate::storage::models::{AgentAction, Capture, MeetingNote, NewAgentAction, NewMeetingNote};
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
    pub memory_cache: Arc<MemoryCache>,
    pub archive_manager: Arc<ArchiveManager>,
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

// ── Meeting Notes CRUD ──

#[tauri::command]
pub fn save_meeting_note(state: State<AppState>, note: NewMeetingNote) -> Result<i64, String> {
    state.db.insert_meeting_note(&note).map_err(|e| format!("Save error: {}", e))
}

#[tauri::command]
pub fn get_meeting_notes(state: State<AppState>, limit: Option<i64>) -> Result<Vec<MeetingNote>, String> {
    state.db.get_meeting_notes(limit.unwrap_or(50)).map_err(|e| format!("Query error: {}", e))
}

#[tauri::command]
pub fn get_meeting_note_by_id(state: State<AppState>, id: i64) -> Result<Option<MeetingNote>, String> {
    state.db.get_meeting_note_by_id(id).map_err(|e| format!("Query error: {}", e))
}

#[tauri::command]
pub fn delete_meeting_note(state: State<AppState>, id: i64) -> Result<bool, String> {
    state.db.delete_meeting_note(id).map_err(|e| format!("Delete error: {}", e))
}

// ── Semantic / Hybrid Search ──

#[tauri::command]
pub fn semantic_search(state: State<AppState>, query: String, limit: Option<i64>) -> Result<Vec<Capture>, String> {
    let limit = limit.unwrap_or(20);

    // 1. Try hot layer text search first (instant)
    let hot_results = state.memory_cache.search_text(&query, limit as usize);
    if !hot_results.is_empty() {
        return Ok(hot_results.into_iter().map(|c| Capture {
            id: c.id, app_name: c.app_name, window_title: c.window_title, content: c.content, captured_at: c.captured_at,
        }).collect());
    }

    // 2. Try embedding-based search if API key available
    let settings = state.settings.get();
    if let Some(svc) = crate::storage::embedding::EmbeddingService::from_settings(&settings) {
        if let Ok(query_emb) = svc.embed(&query) {
            if let Ok(results) = state.db.vector_search(&query_emb, limit) {
                if !results.is_empty() {
                    return Ok(results.into_iter().map(|(c, _score)| c).collect());
                }
            }
        }
    }

    // 3. Fallback to FTS5
    state.db.search(&query, limit, 0).map_err(|e| format!("Search error: {}", e))
}

#[tauri::command]
pub fn hybrid_search(state: State<AppState>, query: String, limit: Option<i64>) -> Result<Vec<Capture>, String> {
    let limit = limit.unwrap_or(20);

    // FTS5 results
    let fts_results = state.db.search(&query, limit, 0).map_err(|e| format!("FTS error: {}", e))?;

    // Vector results (if available)
    let settings = state.settings.get();
    let vec_results = if let Some(svc) = crate::storage::embedding::EmbeddingService::from_settings(&settings) {
        svc.embed(&query).ok().and_then(|emb| state.db.vector_search(&emb, limit).ok()).unwrap_or_default()
    } else {
        Vec::new()
    };

    // Merge and deduplicate by id, preferring vector results for ranking
    let mut seen = std::collections::HashSet::new();
    let mut merged = Vec::new();

    for (cap, _score) in vec_results {
        if seen.insert(cap.id) {
            merged.push(cap);
        }
    }
    for cap in fts_results {
        if seen.insert(cap.id) {
            merged.push(cap);
        }
    }

    merged.truncate(limit as usize);
    Ok(merged)
}

#[tauri::command]
pub fn get_memory_stats(state: State<AppState>) -> Result<serde_json::Value, String> {
    let hot_count = state.memory_cache.count();
    let warm_count = state.db.get_capture_count().map_err(|e| format!("{}", e))?;
    let embeddings_count = state.db.get_embedding_count().map_err(|e| format!("{}", e))?;
    let unembedded = state.db.get_unembedded_captures(1).map_err(|e| format!("{}", e))?.len() as i64;
    let (cold_files, cold_size) = state.archive_manager.get_stats();

    Ok(serde_json::json!({
        "hot_count": hot_count,
        "warm_count": warm_count,
        "cold_files": cold_files,
        "cold_size_bytes": cold_size,
        "embeddings_count": embeddings_count,
        "embeddings_pending": if unembedded > 0 { warm_count - embeddings_count } else { 0 },
    }))
}

// ── Agent Actions (L1/L2/L3) ──

#[tauri::command]
pub fn enqueue_agent_action(state: State<AppState>, action: NewAgentAction) -> Result<i64, String> {
    let id = state.db.insert_agent_action(&action).map_err(|e| format!("Enqueue error: {}", e))?;

    // L1 actions auto-execute immediately
    if action.level == "L1" {
        let result = execute_l1_action(&state, &action);
        let status = if result.is_ok() { "executed" } else { "failed" };
        let result_str = match &result {
            Ok(r) => Some(r.as_str()),
            Err(e) => Some(e.as_str()),
        };
        state.db.update_action_status(id, status, result_str).ok();
    }

    Ok(id)
}

fn execute_l1_action(state: &State<AppState>, action: &NewAgentAction) -> Result<String, String> {
    match action.action_type.as_str() {
        "summarize" | "extract_tasks" | "classify" | "tag" => {
            // These need LLM call — delegate to agent_summarize logic
            Ok(format!("L1 action '{}' queued for processing", action.action_type))
        }
        _ => Ok("Unknown L1 action".into()),
    }
}

#[tauri::command]
pub fn get_pending_actions(state: State<AppState>, level: Option<String>) -> Result<Vec<AgentAction>, String> {
    state.db.get_pending_actions(level.as_deref()).map_err(|e| format!("Query error: {}", e))
}

#[tauri::command]
pub fn approve_action(state: State<AppState>, id: i64) -> Result<bool, String> {
    state.db.update_action_status(id, "approved", None).map_err(|e| format!("Approve error: {}", e))
}

#[tauri::command]
pub fn dismiss_action(state: State<AppState>, id: i64) -> Result<bool, String> {
    state.db.update_action_status(id, "dismissed", None).map_err(|e| format!("Dismiss error: {}", e))
}

#[tauri::command]
pub fn get_action_history(state: State<AppState>, limit: Option<i64>) -> Result<Vec<AgentAction>, String> {
    state.db.get_action_history(limit.unwrap_or(50)).map_err(|e| format!("Query error: {}", e))
}

// ── LLM-powered agent commands ──

#[tauri::command]
pub fn agent_summarize(state: State<AppState>, content: String) -> Result<String, String> {
    let settings = state.settings.get();
    call_llm(&settings, &format!(
        "Summarize the following content in 2-3 concise sentences. Respond in the same language as the content.\n\n{}",
        &content[..content.len().min(4000)]
    ))
}

#[tauri::command]
pub fn agent_extract_tasks(state: State<AppState>, content: String) -> Result<Vec<String>, String> {
    let settings = state.settings.get();
    let response = call_llm(&settings, &format!(
        "Extract all action items and tasks from the following content. Return each task on a new line, prefixed with '- '. Respond in the same language as the content.\n\n{}",
        &content[..content.len().min(4000)]
    ))?;
    Ok(response.lines()
        .map(|l| l.trim_start_matches("- ").trim().to_string())
        .filter(|l| l.len() > 3)
        .collect())
}

#[tauri::command]
pub fn generate_meeting_summary(state: State<AppState>, transcript: String, context: Option<String>) -> Result<serde_json::Value, String> {
    let settings = state.settings.get();
    let ctx = context.map(|c| format!("\n\nMeeting context: {}", c)).unwrap_or_default();
    let prompt = format!(
        "Based on this meeting transcript, provide:\n1. A brief summary (2-3 sentences)\n2. A list of action items (each on a new line prefixed with '- ')\n\nRespond in the same language as the transcript. No markdown, no emoji.\n\nTranscript:\n{}{}",
        &transcript[..transcript.len().min(6000)], ctx
    );
    let response = call_llm(&settings, &prompt)?;

    let parts: Vec<&str> = response.splitn(2, "action item").collect();
    let summary = parts[0].replace("Summary:", "").replace("summary:", "").trim().to_string();
    let action_items: Vec<String> = if parts.len() > 1 {
        parts[1].lines()
            .map(|l| l.trim_start_matches(&['-', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', ')', ' '][..]).trim().to_string())
            .filter(|l| l.len() > 3)
            .collect()
    } else {
        Vec::new()
    };

    Ok(serde_json::json!({ "summary": summary, "action_items": action_items }))
}

/// Call LLM using user's configured API keys.
fn call_llm(settings: &Settings, prompt: &str) -> Result<String, String> {
    let find_key = |provider: &str| -> Option<String> {
        settings.api_keys.iter()
            .find(|k| k.provider == provider && k.enabled && !k.key.is_empty())
            .map(|k| k.key.clone())
    };

    // Try Anthropic first
    if let Some(key) = find_key("anthropic") {
        let key = &key;
        let client = reqwest::blocking::Client::new();
        let resp = client.post("https://api.anthropic.com/v1/messages")
            .header("x-api-key", key)
            .header("anthropic-version", "2023-06-01")
            .header("Content-Type", "application/json")
            .json(&serde_json::json!({
                "model": "claude-sonnet-4-20250514",
                "max_tokens": 2048,
                "messages": [{"role": "user", "content": prompt}]
            }))
            .send()
            .map_err(|e| format!("Anthropic request failed: {}", e))?;
        if resp.status().is_success() {
            let data: serde_json::Value = resp.json().map_err(|e| e.to_string())?;
            return data["content"][0]["text"].as_str().map(|s| s.to_string()).ok_or("No response text".into());
        }
    }

    // Try OpenAI
    if let Some(key) = find_key("openai") {
        let key = &key;
        let client = reqwest::blocking::Client::new();
        let resp = client.post("https://api.openai.com/v1/chat/completions")
            .header("Authorization", format!("Bearer {}", key))
            .header("Content-Type", "application/json")
            .json(&serde_json::json!({
                "model": "gpt-4o",
                "max_tokens": 2048,
                "messages": [{"role": "user", "content": prompt}]
            }))
            .send()
            .map_err(|e| format!("OpenAI request failed: {}", e))?;
        if resp.status().is_success() {
            let data: serde_json::Value = resp.json().map_err(|e| e.to_string())?;
            return data["choices"][0]["message"]["content"].as_str().map(|s| s.to_string()).ok_or("No response text".into());
        }
    }

    // Try Google
    if let Some(key) = find_key("google") {
        let key = &key;
        let client = reqwest::blocking::Client::new();
        let url = format!("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={}", key);
        let resp = client.post(&url)
            .header("Content-Type", "application/json")
            .json(&serde_json::json!({
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {"maxOutputTokens": 2048}
            }))
            .send()
            .map_err(|e| format!("Google request failed: {}", e))?;
        if resp.status().is_success() {
            let data: serde_json::Value = resp.json().map_err(|e| e.to_string())?;
            return data["candidates"][0]["content"]["parts"][0]["text"].as_str().map(|s| s.to_string()).ok_or("No response text".into());
        }
    }

    Err("No LLM API key available".into())
}
