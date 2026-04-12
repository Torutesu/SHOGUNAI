use std::collections::VecDeque;
use std::sync::Mutex;

/// Hot layer: in-memory cache of recent captures (last 24h, max 10000 entries).
/// Provides sub-millisecond text search and vector similarity for recent data.

#[derive(Debug, Clone)]
pub struct CachedCapture {
    pub id: i64,
    pub app_name: String,
    pub window_title: String,
    pub content: String,
    pub captured_at: String,
    pub embedding: Option<Vec<f32>>,
}

pub struct MemoryCache {
    entries: Mutex<VecDeque<CachedCapture>>,
    max_entries: usize,
}

impl MemoryCache {
    pub fn new() -> Self {
        Self {
            entries: Mutex::new(VecDeque::new()),
            max_entries: 10_000,
        }
    }

    pub fn insert(&self, capture: CachedCapture) {
        let mut entries = self.entries.lock().unwrap();
        entries.push_front(capture);
        while entries.len() > self.max_entries {
            entries.pop_back();
        }
    }

    pub fn search_text(&self, query: &str, limit: usize) -> Vec<CachedCapture> {
        let entries = self.entries.lock().unwrap();
        let query_lower = query.to_lowercase();
        let tokens: Vec<&str> = query_lower.split_whitespace().collect();

        entries
            .iter()
            .filter(|c| {
                let haystack = format!("{} {} {}", c.app_name, c.window_title, c.content).to_lowercase();
                tokens.iter().all(|t| haystack.contains(t))
            })
            .take(limit)
            .cloned()
            .collect()
    }

    pub fn search_vector(&self, query_embedding: &[f32], top_k: usize) -> Vec<(CachedCapture, f32)> {
        let entries = self.entries.lock().unwrap();
        let mut results: Vec<(CachedCapture, f32)> = entries
            .iter()
            .filter_map(|c| {
                c.embedding.as_ref().map(|emb| {
                    let sim = cosine_sim(query_embedding, emb);
                    (c.clone(), sim)
                })
            })
            .collect();
        results.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        results.truncate(top_k);
        results
    }

    pub fn get_recent(&self, limit: usize) -> Vec<CachedCapture> {
        let entries = self.entries.lock().unwrap();
        entries.iter().take(limit).cloned().collect()
    }

    pub fn count(&self) -> usize {
        self.entries.lock().unwrap().len()
    }

    /// Load last 24h of captures from database into hot cache on startup.
    pub fn hydrate_from_db(&self, db: &super::Database) {
        if let Ok(captures) = db.get_recent(self.max_entries as i64, 0) {
            let mut entries = self.entries.lock().unwrap();
            entries.clear();
            for c in captures {
                entries.push_back(CachedCapture {
                    id: c.id,
                    app_name: c.app_name,
                    window_title: c.window_title,
                    content: c.content,
                    captured_at: c.captured_at,
                    embedding: None,
                });
            }
            log::info!("Hot cache hydrated with {} entries", entries.len());
        }
    }
}

fn cosine_sim(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() || a.is_empty() {
        return 0.0;
    }
    let mut dot = 0.0f32;
    let mut na = 0.0f32;
    let mut nb = 0.0f32;
    for i in 0..a.len() {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
    }
    let d = na.sqrt() * nb.sqrt();
    if d == 0.0 { 0.0 } else { dot / d }
}
