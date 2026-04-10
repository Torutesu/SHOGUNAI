//! Screen Capture E2E test binary.
//! Tests Accessibility API → SQLite → FTS5 search without Tauri.
//!
//! Usage: cargo run --bin capture_test
//! Requires: macOS Accessibility permission granted to Terminal/IDE

use std::path::PathBuf;

// Import from the library crate
use shogun_lib::capture::accessibility;
use shogun_lib::storage::models::NewCapture;
use shogun_lib::storage::Database;

fn main() {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("debug")).init();

    println!("=== SHOGUN Screen Capture E2E Test ===\n");

    // Step 1: Check Accessibility permission
    println!("[1/5] Checking Accessibility permission...");
    let trusted = accessibility::is_accessibility_trusted();
    if trusted {
        println!("  ✓ Accessibility: TRUSTED");
    } else {
        println!("  ✗ Accessibility: NOT TRUSTED");
        println!("    → Go to System Settings → Privacy & Security → Accessibility");
        println!("    → Add your terminal app (Terminal.app, iTerm2, etc.)");
        println!("    → Then re-run this test.");
        println!("\n  Continuing anyway to test DB path...\n");
    }

    // Step 2: Initialize database
    println!("[2/5] Initializing SQLite + FTS5...");
    let db_dir = PathBuf::from("/tmp/shogun_capture_test");
    let db = match Database::new(db_dir.clone()) {
        Ok(db) => {
            println!("  ✓ Database initialized at {:?}", db_dir.join("shogun.db"));
            db
        }
        Err(e) => {
            println!("  ✗ Database failed: {}", e);
            std::process::exit(1);
        }
    };

    // Step 3: Capture screen text
    println!("[3/5] Attempting screen capture (3 rounds, 2s interval)...");
    let mut capture_count = 0;

    for i in 1..=3 {
        println!("\n  --- Round {}/3 ---", i);
        match accessibility::get_focused_window_info() {
            Some(info) => {
                println!("  App:    {}", info.app_name);
                println!("  Window: {}", info.window_title);
                let preview = if info.content.len() > 200 {
                    format!("{}...", &info.content[..200])
                } else {
                    info.content.clone()
                };
                println!("  Content ({} chars): {}", info.content.len(), preview);

                // Save to DB
                let cap = NewCapture {
                    app_name: info.app_name,
                    window_title: info.window_title,
                    content: info.content,
                };
                match db.insert_capture(&cap) {
                    Ok(id) => {
                        println!("  ✓ Saved to DB (id: {})", id);
                        capture_count += 1;
                    }
                    Err(e) => println!("  ✗ DB insert failed: {}", e),
                }
            }
            None => {
                if trusted {
                    println!("  ✗ No window info returned (focused app may not support AX)");
                } else {
                    println!("  ✗ No window info (expected — Accessibility not trusted)");
                }
            }
        }

        if i < 3 {
            std::thread::sleep(std::time::Duration::from_secs(2));
        }
    }

    // Step 4: Test FTS5 search
    println!("\n[4/5] Testing FTS5 search...");
    if capture_count > 0 {
        let recent = db.get_recent(10, 0).unwrap_or_default();
        println!("  Recent captures: {}", recent.len());

        // Search for something that should exist
        if let Some(first) = recent.first() {
            let search_term = first
                .app_name
                .split_whitespace()
                .next()
                .unwrap_or("test");
            match db.search(search_term, 10, 0) {
                Ok(results) => {
                    println!(
                        "  ✓ FTS5 search for '{}': {} results",
                        search_term,
                        results.len()
                    );
                }
                Err(e) => println!("  ✗ FTS5 search failed: {}", e),
            }
        }
    } else {
        println!("  (skipped — no captures to search)");
        // Insert test data for FTS5 verification
        println!("  Inserting test data for FTS5 verification...");
        db.insert_capture(&NewCapture {
            app_name: "TestApp".into(),
            window_title: "Test Window".into(),
            content: "This is a test capture for SHOGUN FTS5 verification".into(),
        })
        .unwrap();

        match db.search("SHOGUN FTS5", 10, 0) {
            Ok(results) => {
                println!("  ✓ FTS5 search: {} results", results.len());
                assert!(!results.is_empty(), "FTS5 should find test data");
            }
            Err(e) => println!("  ✗ FTS5 search failed: {}", e),
        }
    }

    // Step 5: Summary
    println!("\n[5/5] Summary");
    let total = db.get_capture_count().unwrap_or(0);
    println!("  Total captures in DB: {}", total);
    println!("  Accessibility trusted: {}", trusted);
    println!("  Captures this run: {}", capture_count);

    if trusted && capture_count > 0 {
        println!("\n  ✓✓✓ SCREEN CAPTURE E2E: PASS ✓✓✓");
    } else if !trusted {
        println!("\n  ⚠ PARTIAL: DB+FTS5 works, but Accessibility not granted.");
        println!("  Grant permission and re-run for full test.");
    } else {
        println!("\n  ✗ FAIL: Accessibility trusted but no captures received.");
        println!("  Check if focused app supports AX API.");
    }

    // Cleanup
    let _ = std::fs::remove_dir_all(&db_dir);
    println!("\n  Cleaned up test database.");
}
