use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;

const KEYCHAIN_SERVICE: &str = "com.syogun.desktop";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiKeyConfig {
    pub provider: String,
    #[serde(skip_serializing, default)]
    pub key: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    pub capture_interval_secs: u64,
    pub excluded_apps: Vec<String>,
    pub api_keys: Vec<ApiKeyConfig>,
    pub auto_start_capture: bool,
    pub max_content_length: usize,
    pub data_retention_days: Option<u32>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            capture_interval_secs: 5,
            excluded_apps: vec![
                "1Password".into(),
                "Keychain Access".into(),
                "Bitwarden".into(),
                "LastPass".into(),
                "KeePassXC".into(),
                "Secrets".into(),
                "SHOGUN".into(),
            ],
            api_keys: vec![],
            auto_start_capture: true,
            max_content_length: 10000,
            data_retention_days: None,
        }
    }
}

pub struct SettingsManager {
    path: PathBuf,
    settings: Mutex<Settings>,
}

impl SettingsManager {
    pub fn new(data_dir: PathBuf) -> Self {
        std::fs::create_dir_all(&data_dir).ok();
        let path = data_dir.join("settings.json");

        let mut settings: Settings = if path.exists() {
            match std::fs::read_to_string(&path) {
                Ok(content) => serde_json::from_str(&content).unwrap_or_default(),
                Err(_) => Settings::default(),
            }
        } else {
            let default = Settings::default();
            if let Ok(json) = serde_json::to_string_pretty(&default) {
                std::fs::write(&path, json).ok();
            }
            default
        };

        // Hydrate API keys from keychain
        for key_config in &mut settings.api_keys {
            if let Some(secret) = load_api_key_from_keychain(&key_config.provider) {
                key_config.key = secret;
            }
        }

        log::info!("Settings loaded from {:?}", path);
        Self {
            path,
            settings: Mutex::new(settings),
        }
    }

    pub fn get(&self) -> Settings {
        self.settings.lock().unwrap().clone()
    }

    pub fn update(&self, new_settings: Settings) -> Result<(), String> {
        let json = serde_json::to_string_pretty(&new_settings)
            .map_err(|e| format!("Serialize error: {}", e))?;
        std::fs::write(&self.path, json).map_err(|e| format!("Write error: {}", e))?;
        *self.settings.lock().unwrap() = new_settings;
        Ok(())
    }

    pub fn add_excluded_app(&self, app: String) -> Result<(), String> {
        let mut s = self.settings.lock().unwrap();
        if !s.excluded_apps.contains(&app) {
            s.excluded_apps.push(app);
            self.persist(&s)?;
        }
        Ok(())
    }

    pub fn remove_excluded_app(&self, app: &str) -> Result<(), String> {
        let mut s = self.settings.lock().unwrap();
        s.excluded_apps.retain(|a| a != app);
        self.persist(&s)?;
        Ok(())
    }

    pub fn set_api_key(&self, provider: String, key: String) -> Result<(), String> {
        // Store key in macOS Keychain, not in settings.json
        save_api_key_to_keychain(&provider, &key);

        let mut s = self.settings.lock().unwrap();
        if let Some(existing) = s.api_keys.iter_mut().find(|k| k.provider == provider) {
            existing.key = key;
            existing.enabled = true;
        } else {
            s.api_keys.push(ApiKeyConfig {
                provider,
                key,
                enabled: true,
            });
        }
        self.persist(&s)?;
        Ok(())
    }

    pub fn remove_api_key(&self, provider: &str) -> Result<(), String> {
        delete_api_key_from_keychain(provider);

        let mut s = self.settings.lock().unwrap();
        s.api_keys.retain(|k| k.provider != provider);
        self.persist(&s)?;
        Ok(())
    }

    fn persist(&self, s: &Settings) -> Result<(), String> {
        let json =
            serde_json::to_string_pretty(s).map_err(|e| format!("Serialize error: {}", e))?;
        std::fs::write(&self.path, json).map_err(|e| format!("Write error: {}", e))?;
        Ok(())
    }
}

fn keychain_key_for_provider(provider: &str) -> String {
    format!("api_key_{}", provider)
}

fn save_api_key_to_keychain(provider: &str, key: &str) {
    let keychain_key = keychain_key_for_provider(provider);
    delete_api_key_from_keychain(provider);
    let _ = std::process::Command::new("security")
        .args([
            "add-generic-password",
            "-a", KEYCHAIN_SERVICE,
            "-s", &keychain_key,
            "-w", key,
            "-U",
        ])
        .output();
}

fn load_api_key_from_keychain(provider: &str) -> Option<String> {
    let keychain_key = keychain_key_for_provider(provider);
    let output = std::process::Command::new("security")
        .args(["find-generic-password", "-a", KEYCHAIN_SERVICE, "-s", &keychain_key, "-w"])
        .output()
        .ok()?;

    if output.status.success() {
        Some(String::from_utf8_lossy(&output.stdout).trim().to_string())
    } else {
        None
    }
}

fn delete_api_key_from_keychain(provider: &str) {
    let keychain_key = keychain_key_for_provider(provider);
    let _ = std::process::Command::new("security")
        .args([
            "delete-generic-password",
            "-a", KEYCHAIN_SERVICE,
            "-s", &keychain_key,
        ])
        .output();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_settings_manager() -> SettingsManager {
        let dir = std::env::temp_dir().join(format!("shogun_test_{}", std::process::id()));
        SettingsManager::new(dir)
    }

    #[test]
    fn test_default_settings() {
        let mgr = test_settings_manager();
        let s = mgr.get();
        assert_eq!(s.capture_interval_secs, 5);
        assert!(s.auto_start_capture);
        assert!(!s.excluded_apps.is_empty());
        assert!(s.api_keys.is_empty());
    }

    #[test]
    fn test_update_settings() {
        let mgr = test_settings_manager();
        let mut s = mgr.get();
        s.capture_interval_secs = 10;
        mgr.update(s).unwrap();
        assert_eq!(mgr.get().capture_interval_secs, 10);
    }

    #[test]
    fn test_excluded_apps() {
        let mgr = test_settings_manager();
        let initial_count = mgr.get().excluded_apps.len();

        mgr.add_excluded_app("TestApp".into()).unwrap();
        assert_eq!(mgr.get().excluded_apps.len(), initial_count + 1);

        mgr.remove_excluded_app("TestApp").unwrap();
        assert_eq!(mgr.get().excluded_apps.len(), initial_count);
    }

    #[test]
    fn test_api_keys() {
        let mgr = test_settings_manager();
        mgr.set_api_key("openai".into(), "sk-test".into()).unwrap();

        let s = mgr.get();
        assert_eq!(s.api_keys.len(), 1);
        assert_eq!(s.api_keys[0].provider, "openai");

        mgr.remove_api_key("openai").unwrap();
        assert!(mgr.get().api_keys.is_empty());
    }
}
