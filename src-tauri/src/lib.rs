mod auth;
pub mod capture;
mod commands;
pub mod crypto;
pub mod privacy;
pub mod settings;
pub mod storage;
mod sync;

use auth::AuthManager;
use capture::CaptureEngine;
use capture::audio::AudioEngine;
use commands::AppState;
use settings::SettingsManager;
use std::sync::Arc;
use storage::Database;
use sync::SyncEngine;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    env_logger::init();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .expect("Failed to get app data dir");

            let settings_manager = Arc::new(SettingsManager::new(data_dir.clone()));
            let db = Arc::new(
                Database::new(data_dir.clone()).expect("Failed to initialize database"),
            );
            let capture_engine =
                Arc::new(CaptureEngine::new(db.clone(), settings_manager.clone()));

            // Start capture after a delay to let the app window initialize
            let capture_for_start = capture_engine.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(5));
                if capture::accessibility::is_accessibility_trusted() {
                    capture_for_start.start();
                    log::info!("Capture auto-started");
                }
            });

            if !capture::accessibility::is_accessibility_trusted() {
                log::warn!(
                    "Accessibility not trusted or auto-start disabled — capture paused."
                );
            }

            // Data retention cleanup (runs every hour)
            {
                let db = db.clone();
                let settings = settings_manager.clone();
                std::thread::spawn(move || loop {
                    std::thread::sleep(std::time::Duration::from_secs(3600));
                    let s = settings.get();
                    if let Some(days) = s.data_retention_days {
                        if days > 0 {
                            if let Err(e) = db.delete_older_than(days) {
                                log::error!("Retention cleanup failed: {}", e);
                            }
                        }
                    }
                });
            }

            let sync_engine = Arc::new(SyncEngine::new(db.clone(), settings_manager.clone()));
            let auth_manager = Arc::new(AuthManager::new());
            let audio_engine = Arc::new(AudioEngine::new());

            // Memory 3-layer: hot cache + cold archive
            let memory_cache = Arc::new(storage::memory_cache::MemoryCache::new());
            let archive_manager = Arc::new(storage::archive::ArchiveManager::new(data_dir.clone()));

            // Hydrate hot cache from DB on startup
            memory_cache.hydrate_from_db(&db);

            // Start background meeting monitor (auto-detect Zoom/Meet/Teams)
            audio_engine.start_meeting_monitor();

            // Background embedding job (generates embeddings for unembedded captures)
            {
                let db = db.clone();
                let settings = settings_manager.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(30)); // wait for startup
                    loop {
                        let s = settings.get();
                        if let Some(svc) = storage::embedding::EmbeddingService::from_settings(&s) {
                            if let Ok(unembedded) = db.get_unembedded_captures(10) {
                                for cap in &unembedded {
                                    let text = format!("{} {} {}", cap.app_name, cap.window_title, &cap.content[..cap.content.len().min(2000)]);
                                    if let Ok(emb) = svc.embed(&text) {
                                        db.store_embedding(cap.id, &emb, svc.model_name()).ok();
                                    }
                                }
                                if !unembedded.is_empty() {
                                    log::info!("Embedded {} captures", unembedded.len());
                                }
                            }
                        }
                        std::thread::sleep(std::time::Duration::from_secs(120)); // every 2 min
                    }
                });
            }

            // Configure auth from env (will be overridden by frontend)
            if let (Ok(url), Ok(key)) = (
                std::env::var("SUPABASE_URL"),
                std::env::var("SUPABASE_ANON_KEY"),
            ) {
                auth_manager.configure(url, key);
                auth_manager.try_restore();
            }

            app.manage(AppState {
                db,
                capture_engine,
                settings: settings_manager,
                sync_engine,
                auth: auth_manager,
                audio_engine,
                memory_cache,
                archive_manager,
            });

            // System tray — Kamon icon with context menu
            let command_i = MenuItem::with_id(app, "command", "SHOGUN Command Palette", true, Some("CmdOrCtrl+Space"))?;
            let search_i = MenuItem::with_id(app, "search", "Search Memory", true, Some("CmdOrCtrl+K"))?;
            let settings_i =
                MenuItem::with_id(app, "settings", "Settings", true, Some("CmdOrCtrl+,"))?;
            let pause_i =
                MenuItem::with_id(app, "pause", "Pause Memory", true, None::<&str>)?;
            let quit_i =
                MenuItem::with_id(app, "quit", "Quit SHOGUN", true, Some("CmdOrCtrl+Q"))?;

            let menu = Menu::with_items(app, &[&command_i, &search_i, &settings_i, &pause_i, &quit_i])?;

            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("SHOGUN — Work Memory")
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "command" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                            let _ = window.eval("window.__SHOGUN_COMMAND_PALETTE__()");
                        }
                    }
                    "search" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                            let _ = window.eval("window.__SHOGUN_NAV__('search')");
                        }
                    }
                    "settings" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                            let _ = window.eval("window.__SHOGUN_NAV__('settings')");
                        }
                    }
                    "pause" => {
                        let state = app.state::<AppState>();
                        if state.capture_engine.is_running() {
                            state.capture_engine.stop();
                            log::info!("Memory paused");
                        } else {
                            state.capture_engine.start();
                            log::info!("Memory resumed");
                        }
                    }
                    "quit" => {
                        let state = app.state::<AppState>();
                        state.capture_engine.stop();
                        state.sync_engine.stop();
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::search_captures,
            commands::get_recent_captures,
            commands::get_capture_status,
            commands::toggle_capture,
            commands::get_capture_count,
            commands::check_accessibility,
            commands::check_screen_recording,
            commands::get_settings,
            commands::update_settings,
            commands::add_excluded_app,
            commands::remove_excluded_app,
            commands::set_api_key,
            commands::remove_api_key,
            commands::get_capture_by_id,
            commands::delete_capture,
            commands::get_distinct_apps,
            commands::cleanup_old_captures,
            commands::export_data,
            commands::search_captures_filtered,
            commands::start_sync,
            commands::stop_sync,
            commands::get_sync_status,
            commands::configure_auth,
            commands::get_auth_state,
            commands::get_access_token,
            commands::sign_in,
            commands::sign_up,
            commands::sign_out,
            commands::get_google_oauth_url,
            commands::handle_oauth_callback,
            commands::try_restore_session,
            commands::get_knowledge_stats,
            commands::get_knowledge_nodes,
            commands::start_focus_session,
            commands::complete_focus_session,
            commands::start_meeting_recording,
            commands::stop_meeting_recording,
            commands::get_meeting_status,
            // Meeting notes CRUD
            commands::save_meeting_note,
            commands::get_meeting_notes,
            commands::get_meeting_note_by_id,
            commands::delete_meeting_note,
            commands::generate_meeting_summary,
            // Semantic / hybrid search
            commands::semantic_search,
            commands::hybrid_search,
            commands::get_memory_stats,
            // Agent actions (L1/L2/L3)
            commands::enqueue_agent_action,
            commands::get_pending_actions,
            commands::approve_action,
            commands::dismiss_action,
            commands::get_action_history,
            commands::agent_summarize,
            commands::agent_extract_tasks,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
