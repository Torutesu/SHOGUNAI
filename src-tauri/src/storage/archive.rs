use flate2::write::GzEncoder;
use flate2::read::GzDecoder;
use flate2::Compression;
use std::fs;
use std::io::{Read, Write};
use std::path::PathBuf;

/// Cold layer: compressed archive for captures older than the warm threshold.
/// Stores monthly gzipped JSON files for space efficiency.

pub struct ArchiveManager {
    archive_dir: PathBuf,
}

impl ArchiveManager {
    pub fn new(data_dir: PathBuf) -> Self {
        let archive_dir = data_dir.join("archive");
        fs::create_dir_all(&archive_dir).ok();
        Self { archive_dir }
    }

    /// Archive captures older than `days_threshold` from the database.
    /// Returns the number of captures archived.
    pub fn archive_old_captures(&self, db: &super::Database, days_threshold: u32) -> Result<usize, String> {
        // Get captures to archive (older than threshold, up to 1000 at a time)
        let captures = db
            .get_recent(100_000, 0)
            .map_err(|e| format!("Failed to get captures for archiving: {}", e))?;

        let cutoff = chrono::Utc::now() - chrono::Duration::days(days_threshold as i64);
        let cutoff_str = cutoff.format("%Y-%m-%d").to_string();

        let to_archive: Vec<_> = captures
            .into_iter()
            .filter(|c| c.captured_at < cutoff_str)
            .collect();

        if to_archive.is_empty() {
            return Ok(0);
        }

        // Group by month
        let mut by_month: std::collections::HashMap<String, Vec<&super::models::Capture>> = std::collections::HashMap::new();
        for cap in &to_archive {
            let month_key = if cap.captured_at.len() >= 7 {
                cap.captured_at[..7].to_string()
            } else {
                "unknown".to_string()
            };
            by_month.entry(month_key).or_default().push(cap);
        }

        // Write each month to gzipped JSON (append if exists)
        for (month, caps) in &by_month {
            let path = self.archive_dir.join(format!("{}.json.gz", month));

            // Load existing if present
            let mut existing: Vec<serde_json::Value> = if path.exists() {
                let file = fs::File::open(&path).map_err(|e| e.to_string())?;
                let mut decoder = GzDecoder::new(file);
                let mut json_str = String::new();
                decoder.read_to_string(&mut json_str).map_err(|e| e.to_string())?;
                serde_json::from_str(&json_str).unwrap_or_default()
            } else {
                Vec::new()
            };

            // Append new captures
            for cap in caps {
                existing.push(serde_json::json!({
                    "id": cap.id,
                    "app_name": cap.app_name,
                    "window_title": cap.window_title,
                    "content": cap.content,
                    "captured_at": cap.captured_at,
                }));
            }

            // Write compressed
            let json = serde_json::to_string(&existing).map_err(|e| e.to_string())?;
            let file = fs::File::create(&path).map_err(|e| e.to_string())?;
            let mut encoder = GzEncoder::new(file, Compression::default());
            encoder.write_all(json.as_bytes()).map_err(|e| e.to_string())?;
            encoder.finish().map_err(|e| e.to_string())?;
        }

        // Delete archived captures from SQLite
        let count = to_archive.len();
        for cap in &to_archive {
            db.delete_capture(cap.id).ok();
        }

        log::info!("Archived {} captures to cold storage", count);
        Ok(count)
    }

    /// Search across all archived files (slow, last-resort).
    pub fn search_archives(&self, query: &str) -> Result<Vec<super::models::Capture>, String> {
        let query_lower = query.to_lowercase();
        let tokens: Vec<&str> = query_lower.split_whitespace().collect();
        let mut results = Vec::new();

        let entries = fs::read_dir(&self.archive_dir).map_err(|e| e.to_string())?;
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("gz") {
                continue;
            }

            let file = fs::File::open(&path).map_err(|e| e.to_string())?;
            let mut decoder = GzDecoder::new(file);
            let mut json_str = String::new();
            if decoder.read_to_string(&mut json_str).is_err() {
                continue;
            }

            let captures: Vec<serde_json::Value> = serde_json::from_str(&json_str).unwrap_or_default();
            for cap in captures {
                let content = format!(
                    "{} {} {}",
                    cap["app_name"].as_str().unwrap_or(""),
                    cap["window_title"].as_str().unwrap_or(""),
                    cap["content"].as_str().unwrap_or("")
                )
                .to_lowercase();

                if tokens.iter().all(|t| content.contains(t)) {
                    results.push(super::models::Capture {
                        id: cap["id"].as_i64().unwrap_or(0),
                        app_name: cap["app_name"].as_str().unwrap_or("").to_string(),
                        window_title: cap["window_title"].as_str().unwrap_or("").to_string(),
                        content: cap["content"].as_str().unwrap_or("").to_string(),
                        captured_at: cap["captured_at"].as_str().unwrap_or("").to_string(),
                    });
                }
            }
        }

        Ok(results)
    }

    /// Get stats about archived data.
    pub fn get_stats(&self) -> (usize, u64) {
        let mut file_count = 0usize;
        let mut total_size = 0u64;

        if let Ok(entries) = fs::read_dir(&self.archive_dir) {
            for entry in entries.flatten() {
                if entry.path().extension().and_then(|e| e.to_str()) == Some("gz") {
                    file_count += 1;
                    total_size += entry.metadata().map(|m| m.len()).unwrap_or(0);
                }
            }
        }

        (file_count, total_size)
    }
}
