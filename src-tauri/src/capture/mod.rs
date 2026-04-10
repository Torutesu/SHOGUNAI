pub mod accessibility;
pub mod ocr;

use crate::privacy;
use crate::settings::SettingsManager;
use crate::storage::models::NewCapture;
use crate::storage::Database;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

pub struct CaptureEngine {
    db: Arc<Database>,
    settings: Arc<SettingsManager>,
    running: Arc<AtomicBool>,
}

impl CaptureEngine {
    pub fn new(db: Arc<Database>, settings: Arc<SettingsManager>) -> Self {
        Self {
            db,
            settings,
            running: Arc::new(AtomicBool::new(false)),
        }
    }

    pub fn is_running(&self) -> bool {
        self.running.load(Ordering::Relaxed)
    }

    pub fn start(&self) {
        // Use compare_exchange to prevent race condition on double-start
        if self
            .running
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return; // Already running
        }
        let running = self.running.clone();
        let db = self.db.clone();
        let settings = self.settings.clone();
        let last_hash = Arc::new(std::sync::Mutex::new(0u64));

        std::thread::spawn(move || {
            log::info!("Capture engine started");
            while running.load(Ordering::Relaxed) {
                let current_settings = settings.get();
                let interval = Duration::from_secs(current_settings.capture_interval_secs);
                let max_len = current_settings.max_content_length;

                if let Some(info) = accessibility::get_focused_window_info() {
                    let is_excluded = current_settings
                        .excluded_apps
                        .iter()
                        .any(|app| info.app_name.contains(app.as_str()));

                    // Skip private/incognito windows
                    let is_private = privacy::is_private_window(&info.window_title);

                    if !is_excluded && !is_private {
                        // Primary: Accessibility API text
                        // Fallback: Vision OCR if Accessibility returned no text
                        let raw_content = if info.content.trim().is_empty() {
                            log::debug!(
                                "Accessibility empty for {}, trying OCR fallback",
                                info.app_name
                            );
                            ocr::capture_screen_ocr().unwrap_or_default()
                        } else {
                            info.content
                        };

                        // Mask sensitive data (credit cards, SSN, API keys, passwords)
                        let filtered_content = privacy::mask_sensitive_data(&raw_content);

                        let content = if filtered_content.len() > max_len {
                            filtered_content[..max_len].to_string()
                        } else {
                            filtered_content
                        };

                        let content_hash = Self::hash_content(&content);
                        let mut prev = last_hash.lock().unwrap();
                        if content_hash != *prev && !content.trim().is_empty() {
                            let capture = NewCapture {
                                app_name: info.app_name,
                                window_title: info.window_title,
                                content,
                            };
                            match db.insert_capture(&capture) {
                                Ok(id) => {
                                    log::debug!("Captured #{}: {}", id, capture.app_name)
                                }
                                Err(e) => log::error!("Capture insert failed: {}", e),
                            }
                            *prev = content_hash;
                        }
                    }
                }
                std::thread::sleep(interval);
            }
            log::info!("Capture engine stopped");
        });
    }

    pub fn stop(&self) {
        self.running.store(false, Ordering::Relaxed);
    }

    fn hash_content(content: &str) -> u64 {
        use std::hash::{Hash, Hasher};
        let mut hasher = std::collections::hash_map::DefaultHasher::new();
        content.hash(&mut hasher);
        hasher.finish()
    }
}
