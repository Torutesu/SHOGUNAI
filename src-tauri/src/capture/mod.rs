pub mod accessibility;
pub mod audio;
pub mod ocr;

use crate::privacy;
use crate::settings::SettingsManager;
use crate::storage::models::NewCapture;
use crate::storage::Database;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// Adaptive capture interval bounds
const MIN_INTERVAL_MS: u64 = 1000;
const MAX_INTERVAL_MS: u64 = 30000;
const IDLE_THRESHOLD_SECS: u64 = 60;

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
        if self
            .running
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return;
        }
        let running = self.running.clone();
        let db = self.db.clone();
        let settings = self.settings.clone();

        std::thread::spawn(move || {
            log::info!("Capture engine started (event-driven adaptive mode)");

            let mut last_hash: u64 = 0;
            let mut last_app = String::new();
            let mut last_title = String::new();
            let mut last_change = Instant::now();
            let mut consecutive_unchanged = 0u32;

            while running.load(Ordering::Relaxed) {
                let current_settings = settings.get();
                let base_interval_ms = current_settings.capture_interval_secs * 1000;
                let max_len = current_settings.max_content_length;

                // Adaptive interval: speed up on window changes, slow down when idle
                let interval_ms = Self::compute_adaptive_interval(
                    base_interval_ms,
                    consecutive_unchanged,
                    last_change.elapsed().as_secs(),
                );

                if let Some(info) = accessibility::get_focused_window_info() {
                    let is_excluded = current_settings
                        .excluded_apps
                        .iter()
                        .any(|app| info.app_name.contains(app.as_str()));
                    let is_private = privacy::is_private_window(&info.window_title);

                    // Detect window/app change → capture immediately
                    let context_changed =
                        info.app_name != last_app || info.window_title != last_title;

                    if context_changed {
                        last_app = info.app_name.clone();
                        last_title = info.window_title.clone();
                        last_change = Instant::now();
                        consecutive_unchanged = 0;
                        log::debug!("Context switch: {} — {}", info.app_name, info.window_title);
                    }

                    if !is_excluded && !is_private {
                        let raw_content = if info.content.trim().is_empty() {
                            ocr::capture_screen_ocr().unwrap_or_default()
                        } else {
                            info.content
                        };

                        let filtered_content = privacy::mask_sensitive_data(&raw_content);

                        let content = if filtered_content.len() > max_len {
                            filtered_content[..max_len].to_string()
                        } else {
                            filtered_content
                        };

                        let content_hash = Self::hash_content(&content);

                        if content_hash != last_hash && !content.trim().is_empty() {
                            let capture = NewCapture {
                                app_name: info.app_name,
                                window_title: info.window_title,
                                content,
                            };
                            match db.insert_capture(&capture) {
                                Ok(id) => {
                                    log::debug!("Captured #{}: {}", id, capture.app_name);
                                }
                                Err(e) => log::error!("Capture insert failed: {}", e),
                            }
                            last_hash = content_hash;
                            consecutive_unchanged = 0;
                        } else {
                            consecutive_unchanged = consecutive_unchanged.saturating_add(1);
                        }
                    }
                }

                std::thread::sleep(Duration::from_millis(interval_ms));
            }
            log::info!("Capture engine stopped");
        });
    }

    pub fn stop(&self) {
        self.running.store(false, Ordering::Relaxed);
    }

    /// Compute adaptive capture interval:
    /// - When content changes frequently: use base interval (or faster)
    /// - When idle (same content repeatedly): gradually slow down to save CPU/battery
    /// - Cap between MIN and MAX bounds
    fn compute_adaptive_interval(
        base_ms: u64,
        consecutive_unchanged: u32,
        secs_since_last_change: u64,
    ) -> u64 {
        let interval = if secs_since_last_change > IDLE_THRESHOLD_SECS {
            // Idle: exponentially back off (2x, 4x, 8x...)
            let backoff = std::cmp::min(consecutive_unchanged, 5) as u64;
            base_ms * (1 << backoff)
        } else if consecutive_unchanged == 0 {
            // Just changed: capture at half the base interval for responsiveness
            base_ms / 2
        } else {
            base_ms
        };

        interval.clamp(MIN_INTERVAL_MS, MAX_INTERVAL_MS)
    }

    fn hash_content(content: &str) -> u64 {
        use std::hash::{Hash, Hasher};
        let mut hasher = std::collections::hash_map::DefaultHasher::new();
        content.hash(&mut hasher);
        hasher.finish()
    }
}
