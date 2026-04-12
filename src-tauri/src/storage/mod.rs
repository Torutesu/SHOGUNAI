pub mod archive;
pub mod embedding;
pub mod memory_cache;
pub mod models;

use models::{AgentAction, Capture, MeetingNote, NewAgentAction, NewCapture, NewMeetingNote};
use rusqlite::{params, Connection};
use std::path::PathBuf;
use std::sync::Mutex;

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn new(data_dir: PathBuf) -> Result<Self, rusqlite::Error> {
        std::fs::create_dir_all(&data_dir).ok();
        let db_path = data_dir.join("shogun.db");
        let conn = Connection::open(&db_path)?;

        conn.execute_batch("PRAGMA journal_mode=WAL;")?;
        conn.execute_batch("PRAGMA synchronous=NORMAL;")?;

        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS captures (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                app_name TEXT NOT NULL,
                window_title TEXT NOT NULL DEFAULT '',
                content TEXT NOT NULL,
                captured_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE VIRTUAL TABLE IF NOT EXISTS captures_fts USING fts5(
                app_name,
                window_title,
                content,
                content='captures',
                content_rowid='id'
            );

            CREATE TRIGGER IF NOT EXISTS captures_ai AFTER INSERT ON captures BEGIN
                INSERT INTO captures_fts(rowid, app_name, window_title, content)
                VALUES (new.id, new.app_name, new.window_title, new.content);
            END;

            CREATE TRIGGER IF NOT EXISTS captures_ad AFTER DELETE ON captures BEGIN
                INSERT INTO captures_fts(captures_fts, rowid, app_name, window_title, content)
                VALUES ('delete', old.id, old.app_name, old.window_title, old.content);
            END;

            CREATE TRIGGER IF NOT EXISTS captures_au AFTER UPDATE ON captures BEGIN
                INSERT INTO captures_fts(captures_fts, rowid, app_name, window_title, content)
                VALUES ('delete', old.id, old.app_name, old.window_title, old.content);
                INSERT INTO captures_fts(rowid, app_name, window_title, content)
                VALUES (new.id, new.app_name, new.window_title, new.content);
            END;

            CREATE INDEX IF NOT EXISTS idx_captures_app ON captures(app_name);
            CREATE INDEX IF NOT EXISTS idx_captures_time ON captures(captured_at);

            -- Knowledge Graph
            CREATE TABLE IF NOT EXISTS knowledge_nodes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                type TEXT NOT NULL CHECK (type IN ('person', 'organization', 'project', 'task', 'document')),
                name TEXT NOT NULL,
                metadata TEXT DEFAULT '{}',
                mention_count INTEGER DEFAULT 1,
                first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
                last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
                UNIQUE(type, name)
            );

            CREATE TABLE IF NOT EXISTS knowledge_edges (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source_id INTEGER NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
                target_id INTEGER NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
                relation TEXT NOT NULL,
                weight REAL DEFAULT 1.0,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS focus_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                task_name TEXT NOT NULL,
                context_note TEXT,
                started_at TEXT NOT NULL DEFAULT (datetime('now')),
                completed_at TEXT,
                duration_seconds INTEGER
            );

            CREATE INDEX IF NOT EXISTS idx_kn_type ON knowledge_nodes(type);
            CREATE INDEX IF NOT EXISTS idx_kn_name ON knowledge_nodes(name);
            CREATE INDEX IF NOT EXISTS idx_ke_source ON knowledge_edges(source_id);
            CREATE INDEX IF NOT EXISTS idx_ke_target ON knowledge_edges(target_id);

            -- Meeting notes
            CREATE TABLE IF NOT EXISTS meeting_notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                transcript TEXT NOT NULL,
                transcript_segments TEXT DEFAULT '[]',
                summary TEXT DEFAULT '',
                note_content TEXT DEFAULT '',
                note_blocks TEXT DEFAULT '[]',
                action_items TEXT DEFAULT '[]',
                duration_seconds REAL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            -- Vector embeddings for semantic search
            CREATE TABLE IF NOT EXISTS capture_embeddings (
                capture_id INTEGER PRIMARY KEY REFERENCES captures(id) ON DELETE CASCADE,
                embedding BLOB NOT NULL,
                model TEXT NOT NULL DEFAULT 'text-embedding-3-small',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            -- Agent action queue (L1/L2/L3)
            CREATE TABLE IF NOT EXISTS agent_actions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                agent_name TEXT NOT NULL,
                level TEXT NOT NULL CHECK (level IN ('L1','L2','L3')),
                action_type TEXT NOT NULL,
                title TEXT NOT NULL,
                preview TEXT DEFAULT '',
                payload TEXT DEFAULT '{}',
                status TEXT NOT NULL DEFAULT 'pending',
                result TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                resolved_at TEXT
            );

            -- Capture tags
            CREATE TABLE IF NOT EXISTS capture_tags (
                capture_id INTEGER NOT NULL REFERENCES captures(id) ON DELETE CASCADE,
                tag TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                PRIMARY KEY (capture_id, tag)
            );

            CREATE INDEX IF NOT EXISTS idx_meeting_notes_time ON meeting_notes(created_at);
            CREATE INDEX IF NOT EXISTS idx_agent_actions_status ON agent_actions(status);
            CREATE INDEX IF NOT EXISTS idx_agent_actions_level ON agent_actions(level);",
        )?;

        log::info!("Database initialized at {:?}", db_path);
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn insert_capture(&self, capture: &NewCapture) -> Result<i64, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO captures (app_name, window_title, content) VALUES (?1, ?2, ?3)",
            params![capture.app_name, capture.window_title, capture.content],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn search(&self, query: &str, limit: i64, offset: i64) -> Result<Vec<Capture>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT c.id, c.app_name, c.window_title, c.content, c.captured_at
             FROM captures_fts fts
             JOIN captures c ON c.id = fts.rowid
             WHERE captures_fts MATCH ?1
             ORDER BY rank
             LIMIT ?2 OFFSET ?3",
        )?;

        let captures = stmt
            .query_map(params![query, limit, offset], |row| {
                Ok(Capture {
                    id: row.get(0)?,
                    app_name: row.get(1)?,
                    window_title: row.get(2)?,
                    content: row.get(3)?,
                    captured_at: row.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(captures)
    }

    pub fn get_recent(&self, limit: i64, offset: i64) -> Result<Vec<Capture>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, app_name, window_title, content, captured_at
             FROM captures
             ORDER BY captured_at DESC
             LIMIT ?1 OFFSET ?2",
        )?;

        let captures = stmt
            .query_map(params![limit, offset], |row| {
                Ok(Capture {
                    id: row.get(0)?,
                    app_name: row.get(1)?,
                    window_title: row.get(2)?,
                    content: row.get(3)?,
                    captured_at: row.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(captures)
    }

    pub fn get_capture_count(&self) -> Result<i64, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.query_row("SELECT COUNT(*) FROM captures", [], |row| row.get(0))
    }

    pub fn get_capture_by_id(&self, id: i64) -> Result<Option<Capture>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, app_name, window_title, content, captured_at
             FROM captures WHERE id = ?1",
        )?;
        let mut rows = stmt.query_map(params![id], |row| {
            Ok(Capture {
                id: row.get(0)?,
                app_name: row.get(1)?,
                window_title: row.get(2)?,
                content: row.get(3)?,
                captured_at: row.get(4)?,
            })
        })?;
        match rows.next() {
            Some(row) => Ok(Some(row?)),
            None => Ok(None),
        }
    }

    pub fn delete_capture(&self, id: i64) -> Result<bool, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute("DELETE FROM captures WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn delete_older_than(&self, days: u32) -> Result<usize, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute(
            "DELETE FROM captures WHERE captured_at < datetime('now', ?1)",
            params![format!("-{} days", days)],
        )?;
        if affected > 0 {
            log::info!("Cleaned up {} captures older than {} days", affected, days);
        }
        Ok(affected)
    }

    pub fn get_distinct_apps(&self) -> Result<Vec<String>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt =
            conn.prepare("SELECT DISTINCT app_name FROM captures ORDER BY app_name")?;
        let apps = stmt
            .query_map([], |row| row.get(0))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(apps)
    }

    pub fn get_captures_after_id(
        &self,
        after_id: i64,
        limit: i64,
    ) -> Result<Vec<Capture>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, app_name, window_title, content, captured_at
             FROM captures
             WHERE id > ?1
             ORDER BY id ASC
             LIMIT ?2",
        )?;
        let captures = stmt
            .query_map(params![after_id, limit], |row| {
                Ok(Capture {
                    id: row.get(0)?,
                    app_name: row.get(1)?,
                    window_title: row.get(2)?,
                    content: row.get(3)?,
                    captured_at: row.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(captures)
    }

    // ── Knowledge Graph ──

    /// Upsert a knowledge node. If it exists, increment mention_count and update last_seen_at.
    pub fn upsert_knowledge_node(
        &self,
        node_type: &str,
        name: &str,
    ) -> Result<i64, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO knowledge_nodes (type, name)
             VALUES (?1, ?2)
             ON CONFLICT(type, name) DO UPDATE SET
               mention_count = mention_count + 1,
               last_seen_at = datetime('now')",
            params![node_type, name],
        )?;
        let id = conn.query_row(
            "SELECT id FROM knowledge_nodes WHERE type = ?1 AND name = ?2",
            params![node_type, name],
            |row| row.get(0),
        )?;
        Ok(id)
    }

    pub fn add_knowledge_edge(
        &self,
        source_id: i64,
        target_id: i64,
        relation: &str,
    ) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO knowledge_edges (source_id, target_id, relation) VALUES (?1, ?2, ?3)",
            params![source_id, target_id, relation],
        )?;
        Ok(())
    }

    pub fn get_knowledge_nodes(
        &self,
        node_type: Option<&str>,
        limit: i64,
    ) -> Result<Vec<(i64, String, String, i64, String)>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let (sql, params_vec): (String, Vec<Box<dyn rusqlite::types::ToSql>>) = if let Some(t) = node_type {
            (
                "SELECT id, type, name, mention_count, last_seen_at FROM knowledge_nodes WHERE type = ?1 ORDER BY last_seen_at DESC LIMIT ?2".to_string(),
                vec![Box::new(t.to_string()), Box::new(limit)],
            )
        } else {
            (
                "SELECT id, type, name, mention_count, last_seen_at FROM knowledge_nodes ORDER BY last_seen_at DESC LIMIT ?1".to_string(),
                vec![Box::new(limit)],
            )
        };
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt
            .query_map(rusqlite::params_from_iter(params_vec), |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, i64>(3)?,
                    row.get::<_, String>(4)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn get_knowledge_stats(&self) -> Result<(i64, i64, i64), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let total: i64 = conn.query_row("SELECT COUNT(*) FROM knowledge_nodes", [], |r| r.get(0))?;
        let people: i64 = conn.query_row(
            "SELECT COUNT(*) FROM knowledge_nodes WHERE type = 'person'",
            [],
            |r| r.get(0),
        )?;
        let projects: i64 = conn.query_row(
            "SELECT COUNT(*) FROM knowledge_nodes WHERE type = 'project'",
            [],
            |r| r.get(0),
        )?;
        Ok((total, people, projects))
    }

    // ── Focus Sessions ──

    pub fn start_focus_session(
        &self,
        task_name: &str,
        context_note: Option<&str>,
    ) -> Result<i64, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO focus_sessions (task_name, context_note) VALUES (?1, ?2)",
            params![task_name, context_note],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn complete_focus_session(&self, id: i64) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE focus_sessions SET completed_at = datetime('now'),
             duration_seconds = CAST((julianday(datetime('now')) - julianday(started_at)) * 86400 AS INTEGER)
             WHERE id = ?1",
            params![id],
        )?;
        Ok(())
    }

    // ── Meeting Notes ──

    pub fn insert_meeting_note(&self, note: &NewMeetingNote) -> Result<i64, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO meeting_notes (title, transcript, transcript_segments, summary, note_content, note_blocks, action_items, duration_seconds)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                note.title,
                note.transcript,
                note.transcript_segments.as_deref().unwrap_or("[]"),
                note.summary.as_deref().unwrap_or(""),
                note.note_content.as_deref().unwrap_or(""),
                note.note_blocks.as_deref().unwrap_or("[]"),
                note.action_items.as_deref().unwrap_or("[]"),
                note.duration_seconds.unwrap_or(0.0),
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn get_meeting_notes(&self, limit: i64) -> Result<Vec<MeetingNote>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, title, transcript, transcript_segments, summary, note_content, note_blocks, action_items, duration_seconds, created_at
             FROM meeting_notes ORDER BY created_at DESC LIMIT ?1",
        )?;
        let notes = stmt
            .query_map(params![limit], |row| {
                Ok(MeetingNote {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    transcript: row.get(2)?,
                    transcript_segments: row.get(3)?,
                    summary: row.get(4)?,
                    note_content: row.get(5)?,
                    note_blocks: row.get(6)?,
                    action_items: row.get(7)?,
                    duration_seconds: row.get(8)?,
                    created_at: row.get(9)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(notes)
    }

    pub fn get_meeting_note_by_id(&self, id: i64) -> Result<Option<MeetingNote>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, title, transcript, transcript_segments, summary, note_content, note_blocks, action_items, duration_seconds, created_at
             FROM meeting_notes WHERE id = ?1",
        )?;
        let mut rows = stmt.query_map(params![id], |row| {
            Ok(MeetingNote {
                id: row.get(0)?,
                title: row.get(1)?,
                transcript: row.get(2)?,
                transcript_segments: row.get(3)?,
                summary: row.get(4)?,
                note_content: row.get(5)?,
                note_blocks: row.get(6)?,
                action_items: row.get(7)?,
                duration_seconds: row.get(8)?,
                created_at: row.get(9)?,
            })
        })?;
        match rows.next() {
            Some(row) => Ok(Some(row?)),
            None => Ok(None),
        }
    }

    pub fn delete_meeting_note(&self, id: i64) -> Result<bool, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute("DELETE FROM meeting_notes WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    // ── Embeddings ──

    pub fn store_embedding(&self, capture_id: i64, embedding: &[f32], model: &str) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let blob: Vec<u8> = embedding.iter().flat_map(|f| f.to_le_bytes()).collect();
        conn.execute(
            "INSERT OR REPLACE INTO capture_embeddings (capture_id, embedding, model) VALUES (?1, ?2, ?3)",
            params![capture_id, blob, model],
        )?;
        Ok(())
    }

    pub fn get_unembedded_captures(&self, limit: i64) -> Result<Vec<Capture>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT c.id, c.app_name, c.window_title, c.content, c.captured_at
             FROM captures c
             WHERE c.id NOT IN (SELECT capture_id FROM capture_embeddings)
             ORDER BY c.id DESC LIMIT ?1",
        )?;
        let captures = stmt
            .query_map(params![limit], |row| {
                Ok(Capture {
                    id: row.get(0)?,
                    app_name: row.get(1)?,
                    window_title: row.get(2)?,
                    content: row.get(3)?,
                    captured_at: row.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(captures)
    }

    pub fn vector_search(&self, query_embedding: &[f32], limit: i64) -> Result<Vec<(Capture, f32)>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT ce.capture_id, ce.embedding, c.id, c.app_name, c.window_title, c.content, c.captured_at
             FROM capture_embeddings ce
             JOIN captures c ON c.id = ce.capture_id",
        )?;
        let mut results: Vec<(Capture, f32)> = stmt
            .query_map([], |row| {
                let blob: Vec<u8> = row.get(1)?;
                let capture = Capture {
                    id: row.get(2)?,
                    app_name: row.get(3)?,
                    window_title: row.get(4)?,
                    content: row.get(5)?,
                    captured_at: row.get(6)?,
                };
                Ok((capture, blob))
            })?
            .filter_map(|r| r.ok())
            .map(|(capture, blob)| {
                let stored: Vec<f32> = blob.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect();
                let sim = cosine_similarity(query_embedding, &stored);
                (capture, sim)
            })
            .collect();
        results.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        results.truncate(limit as usize);
        Ok(results)
    }

    pub fn get_embedding_count(&self) -> Result<i64, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.query_row("SELECT COUNT(*) FROM capture_embeddings", [], |row| row.get(0))
    }

    // ── Agent Actions ──

    pub fn insert_agent_action(&self, action: &NewAgentAction) -> Result<i64, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO agent_actions (agent_name, level, action_type, title, preview, payload)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                action.agent_name,
                action.level,
                action.action_type,
                action.title,
                action.preview.as_deref().unwrap_or(""),
                action.payload.as_deref().unwrap_or("{}"),
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn get_pending_actions(&self, level: Option<&str>) -> Result<Vec<AgentAction>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let (sql, params_vec): (String, Vec<Box<dyn rusqlite::types::ToSql>>) = if let Some(l) = level {
            (
                "SELECT id, agent_name, level, action_type, title, preview, payload, status, result, created_at, resolved_at FROM agent_actions WHERE status = 'pending' AND level = ?1 ORDER BY created_at ASC".to_string(),
                vec![Box::new(l.to_string())],
            )
        } else {
            (
                "SELECT id, agent_name, level, action_type, title, preview, payload, status, result, created_at, resolved_at FROM agent_actions WHERE status = 'pending' ORDER BY created_at ASC".to_string(),
                vec![],
            )
        };
        let mut stmt = conn.prepare(&sql)?;
        let actions = stmt
            .query_map(rusqlite::params_from_iter(params_vec), |row| {
                Ok(AgentAction {
                    id: row.get(0)?,
                    agent_name: row.get(1)?,
                    level: row.get(2)?,
                    action_type: row.get(3)?,
                    title: row.get(4)?,
                    preview: row.get(5)?,
                    payload: row.get(6)?,
                    status: row.get(7)?,
                    result: row.get(8)?,
                    created_at: row.get(9)?,
                    resolved_at: row.get(10)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(actions)
    }

    pub fn update_action_status(&self, id: i64, status: &str, result: Option<&str>) -> Result<bool, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute(
            "UPDATE agent_actions SET status = ?1, result = ?2, resolved_at = datetime('now') WHERE id = ?3",
            params![status, result, id],
        )?;
        Ok(affected > 0)
    }

    pub fn get_action_history(&self, limit: i64) -> Result<Vec<AgentAction>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, agent_name, level, action_type, title, preview, payload, status, result, created_at, resolved_at
             FROM agent_actions ORDER BY created_at DESC LIMIT ?1",
        )?;
        let actions = stmt
            .query_map(params![limit], |row| {
                Ok(AgentAction {
                    id: row.get(0)?,
                    agent_name: row.get(1)?,
                    level: row.get(2)?,
                    action_type: row.get(3)?,
                    title: row.get(4)?,
                    preview: row.get(5)?,
                    payload: row.get(6)?,
                    status: row.get(7)?,
                    result: row.get(8)?,
                    created_at: row.get(9)?,
                    resolved_at: row.get(10)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(actions)
    }

    // ── Tags ──

    pub fn add_capture_tag(&self, capture_id: i64, tag: &str) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT OR IGNORE INTO capture_tags (capture_id, tag) VALUES (?1, ?2)",
            params![capture_id, tag],
        )?;
        Ok(())
    }

    pub fn get_capture_tags(&self, capture_id: i64) -> Result<Vec<String>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT tag FROM capture_tags WHERE capture_id = ?1")?;
        let tags = stmt
            .query_map(params![capture_id], |row| row.get(0))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(tags)
    }
}

// ── Utility: Cosine similarity ──

fn cosine_similarity(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() || a.is_empty() {
        return 0.0;
    }
    let mut dot = 0.0f32;
    let mut norm_a = 0.0f32;
    let mut norm_b = 0.0f32;
    for i in 0..a.len() {
        dot += a[i] * b[i];
        norm_a += a[i] * a[i];
        norm_b += b[i] * b[i];
    }
    let denom = norm_a.sqrt() * norm_b.sqrt();
    if denom == 0.0 { 0.0 } else { dot / denom }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn test_db() -> Database {
        use std::sync::atomic::{AtomicU64, Ordering};
        static COUNTER: AtomicU64 = AtomicU64::new(0);
        let id = COUNTER.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!("shogun_test_{}_{}", std::process::id(), id));
        Database::new(dir).unwrap()
    }

    #[test]
    fn test_insert_and_get_recent() {
        let db = test_db();
        let cap = NewCapture {
            app_name: "Safari".into(),
            window_title: "Google".into(),
            content: "Hello world search results".into(),
        };
        let id = db.insert_capture(&cap).unwrap();
        assert!(id > 0);

        let recent = db.get_recent(10, 0).unwrap();
        assert_eq!(recent.len(), 1);
        assert_eq!(recent[0].app_name, "Safari");
        assert_eq!(recent[0].content, "Hello world search results");
    }

    #[test]
    fn test_fts5_search() {
        let db = test_db();
        db.insert_capture(&NewCapture {
            app_name: "Slack".into(),
            window_title: "#general".into(),
            content: "Meeting tomorrow at 3pm about the roadmap".into(),
        })
        .unwrap();
        db.insert_capture(&NewCapture {
            app_name: "VS Code".into(),
            window_title: "main.rs".into(),
            content: "fn main() { println!(\"hello\"); }".into(),
        })
        .unwrap();

        let results = db.search("meeting roadmap", 10, 0).unwrap();
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].app_name, "Slack");

        let results2 = db.search("println", 10, 0).unwrap();
        assert_eq!(results2.len(), 1);
        assert_eq!(results2[0].app_name, "VS Code");
    }

    #[test]
    fn test_capture_count() {
        let db = test_db();
        assert_eq!(db.get_capture_count().unwrap(), 0);

        db.insert_capture(&NewCapture {
            app_name: "Test".into(),
            window_title: "".into(),
            content: "content".into(),
        })
        .unwrap();
        assert_eq!(db.get_capture_count().unwrap(), 1);
    }

    #[test]
    fn test_delete_capture() {
        let db = test_db();
        let id = db
            .insert_capture(&NewCapture {
                app_name: "Test".into(),
                window_title: "".into(),
                content: "to delete".into(),
            })
            .unwrap();

        assert!(db.delete_capture(id).unwrap());
        assert_eq!(db.get_capture_count().unwrap(), 0);
    }

    #[test]
    fn test_get_capture_by_id() {
        let db = test_db();
        let id = db
            .insert_capture(&NewCapture {
                app_name: "Finder".into(),
                window_title: "Documents".into(),
                content: "file list".into(),
            })
            .unwrap();

        let cap = db.get_capture_by_id(id).unwrap().unwrap();
        assert_eq!(cap.app_name, "Finder");

        assert!(db.get_capture_by_id(9999).unwrap().is_none());
    }

    #[test]
    fn test_distinct_apps() {
        let db = test_db();
        for app in &["Slack", "Safari", "Slack", "VS Code"] {
            db.insert_capture(&NewCapture {
                app_name: app.to_string(),
                window_title: "".into(),
                content: "x".into(),
            })
            .unwrap();
        }

        let apps = db.get_distinct_apps().unwrap();
        assert_eq!(apps, vec!["Safari", "Slack", "VS Code"]);
    }

    #[test]
    fn test_get_captures_after_id() {
        let db = test_db();
        let id1 = db
            .insert_capture(&NewCapture {
                app_name: "A".into(),
                window_title: "".into(),
                content: "first".into(),
            })
            .unwrap();
        let _id2 = db
            .insert_capture(&NewCapture {
                app_name: "B".into(),
                window_title: "".into(),
                content: "second".into(),
            })
            .unwrap();

        let after = db.get_captures_after_id(id1, 10).unwrap();
        assert_eq!(after.len(), 1);
        assert_eq!(after[0].app_name, "B");
    }
}
