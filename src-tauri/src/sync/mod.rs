use crate::crypto;
use crate::settings::SettingsManager;
use crate::storage::Database;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

const SYNC_INTERVAL: Duration = Duration::from_secs(30);
const SYNC_BATCH_SIZE: i64 = 50;

#[derive(Debug, Serialize)]
struct SyncPushRequest {
    device_id: String,
    captures: Vec<SyncCapture>,
}

#[derive(Debug, Serialize)]
struct SyncCapture {
    local_id: i64,
    app_name: String,
    window_title: String,
    content: String,
    encrypted: bool,
    captured_at: String,
}

#[derive(Debug, Deserialize)]
struct SyncPushResponse {
    synced: usize,
    last_local_id: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct SyncCursorResponse {
    last_synced_local_id: i64,
}

pub struct SyncEngine {
    db: Arc<Database>,
    #[allow(dead_code)]
    settings: Arc<SettingsManager>,
    running: Arc<AtomicBool>,
    device_id: String,
}

impl SyncEngine {
    pub fn new(db: Arc<Database>, settings: Arc<SettingsManager>) -> Self {
        let device_id = machine_id();
        Self {
            db,
            settings,
            running: Arc::new(AtomicBool::new(false)),
            device_id,
        }
    }

    pub fn is_running(&self) -> bool {
        self.running.load(Ordering::Relaxed)
    }

    pub fn start(&self, api_url: String, auth_token: String) {
        if self.running.load(Ordering::Relaxed) {
            return;
        }
        self.running.store(true, Ordering::Relaxed);
        let running = self.running.clone();
        let db = self.db.clone();
        let device_id = self.device_id.clone();

        std::thread::spawn(move || {
            log::info!("Sync engine started ({})", api_url);
            let client = reqwest::blocking::Client::new();

            while running.load(Ordering::Relaxed) {
                // Get sync cursor (last synced position)
                let cursor = get_sync_cursor(&client, &api_url, &auth_token, &device_id)
                    .unwrap_or(0);

                // Get unsynced captures
                match db.get_captures_after_id(cursor, SYNC_BATCH_SIZE) {
                    Ok(captures) if !captures.is_empty() => {
                        let count = captures.len();
                        // Derive encryption key from auth token
                        let enc_key = crypto::derive_key(&auth_token);
                        let sync_captures: Vec<SyncCapture> = captures
                            .into_iter()
                            .map(|c| {
                                let encrypted_content =
                                    crypto::encrypt(&c.content, &enc_key)
                                        .unwrap_or_else(|_| c.content.clone());
                                let is_encrypted = encrypted_content != c.content;
                                SyncCapture {
                                    local_id: c.id,
                                    app_name: c.app_name,
                                    window_title: c.window_title,
                                    content: encrypted_content,
                                    encrypted: is_encrypted,
                                    captured_at: c.captured_at,
                                }
                            })
                            .collect();

                        match push_captures(
                            &client,
                            &api_url,
                            &auth_token,
                            &device_id,
                            sync_captures,
                        ) {
                            Ok(resp) => {
                                log::info!("Synced {} captures (last_id: {:?})", resp.synced, resp.last_local_id);
                            }
                            Err(e) => {
                                log::error!("Sync push failed: {} — will retry", e);
                            }
                        }

                        // If we had a full batch, sync again immediately
                        if count as i64 >= SYNC_BATCH_SIZE {
                            continue;
                        }
                    }
                    Ok(_) => {} // No new captures
                    Err(e) => log::error!("Failed to get unsynced captures: {}", e),
                }

                std::thread::sleep(SYNC_INTERVAL);
            }
            log::info!("Sync engine stopped");
        });
    }

    pub fn stop(&self) {
        self.running.store(false, Ordering::Relaxed);
    }
}

fn get_sync_cursor(
    client: &reqwest::blocking::Client,
    api_url: &str,
    token: &str,
    device_id: &str,
) -> Result<i64, String> {
    let resp = client
        .get(format!("{}/sync/cursor?device_id={}", api_url, device_id))
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .map_err(|e| format!("Request failed: {}", e))?;

    let body: SyncCursorResponse = resp.json().map_err(|e| format!("Parse failed: {}", e))?;
    Ok(body.last_synced_local_id)
}

fn push_captures(
    client: &reqwest::blocking::Client,
    api_url: &str,
    token: &str,
    device_id: &str,
    captures: Vec<SyncCapture>,
) -> Result<SyncPushResponse, String> {
    let body = SyncPushRequest {
        device_id: device_id.to_string(),
        captures,
    };

    let resp = client
        .post(format!("{}/sync/push", api_url))
        .header("Authorization", format!("Bearer {}", token))
        .json(&body)
        .send()
        .map_err(|e| format!("Request failed: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Server error: {}", resp.status()));
    }

    resp.json().map_err(|e| format!("Parse failed: {}", e))
}

fn machine_id() -> String {
    // Use a persistent UUID as device identifier, falling back to hostname
    let id_path = dirs_next().unwrap_or_default().join("device_id");
    if let Ok(id) = std::fs::read_to_string(&id_path) {
        return id.trim().to_string();
    }
    let id = uuid::Uuid::new_v4().to_string();
    std::fs::write(&id_path, &id).ok();
    id
}

fn dirs_next() -> Option<std::path::PathBuf> {
    #[cfg(target_os = "macos")]
    {
        std::env::var("HOME")
            .ok()
            .map(|h| std::path::PathBuf::from(h).join("Library/Application Support/com.syogun.desktop"))
    }
    #[cfg(not(target_os = "macos"))]
    {
        std::env::var("HOME")
            .ok()
            .map(|h| std::path::PathBuf::from(h).join(".shogun"))
    }
}
