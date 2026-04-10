use serde::{Deserialize, Serialize};
use std::sync::Mutex;

const SERVICE_NAME: &str = "com.syogun.desktop";
const TOKEN_KEY: &str = "auth_token";
const REFRESH_KEY: &str = "refresh_token";
const PKCE_KEY: &str = "pkce_verifier";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthSession {
    pub access_token: String,
    pub refresh_token: String,
    pub user_id: String,
    pub email: String,
    pub expires_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthState {
    pub is_authenticated: bool,
    pub user_id: Option<String>,
    pub email: Option<String>,
    pub api_url: Option<String>,
}

pub struct AuthManager {
    session: Mutex<Option<AuthSession>>,
    supabase_url: Mutex<String>,
    supabase_anon_key: Mutex<String>,
}

impl AuthManager {
    pub fn new() -> Self {
        Self {
            session: Mutex::new(None),
            supabase_url: Mutex::new(String::new()),
            supabase_anon_key: Mutex::new(String::new()),
        }
    }

    pub fn configure(&self, supabase_url: String, supabase_anon_key: String) {
        *self.supabase_url.lock().unwrap() = supabase_url;
        *self.supabase_anon_key.lock().unwrap() = supabase_anon_key;
    }

    pub fn get_state(&self) -> AuthState {
        let session = self.session.lock().unwrap();
        match session.as_ref() {
            Some(s) => AuthState {
                is_authenticated: true,
                user_id: Some(s.user_id.clone()),
                email: Some(s.email.clone()),
                api_url: Some(self.supabase_url.lock().unwrap().clone()),
            },
            None => AuthState {
                is_authenticated: false,
                user_id: None,
                email: None,
                api_url: None,
            },
        }
    }

    pub fn get_access_token(&self) -> Option<String> {
        let session = self.session.lock().unwrap();
        let session = session.as_ref()?;

        // Check if token is expired (with 60s buffer)
        let now = chrono::Utc::now().timestamp();
        if session.expires_at > 0 && now >= session.expires_at - 60 {
            // Token expired or about to expire — caller should refresh
            return None;
        }
        Some(session.access_token.clone())
    }

    /// Get access token, auto-refreshing if expired.
    pub fn get_valid_token(&self) -> Option<String> {
        if let Some(token) = self.get_access_token() {
            return Some(token);
        }

        // Try to refresh
        let refresh_token = {
            let session = self.session.lock().unwrap();
            session.as_ref().map(|s| s.refresh_token.clone())
        };

        if let Some(rt) = refresh_token {
            let url = self.supabase_url.lock().unwrap().clone();
            let key = self.supabase_anon_key.lock().unwrap().clone();
            if let Ok(new_session) = refresh_session(&url, &key, &rt) {
                let token = new_session.access_token.clone();
                self.set_session(new_session);
                return Some(token);
            }
        }
        None
    }

    pub fn set_session(&self, session: AuthSession) {
        save_to_keychain(TOKEN_KEY, &session.access_token);
        save_to_keychain(REFRESH_KEY, &session.refresh_token);
        *self.session.lock().unwrap() = Some(session);
    }

    pub fn clear_session(&self) {
        delete_from_keychain(TOKEN_KEY);
        delete_from_keychain(REFRESH_KEY);
        delete_from_keychain(PKCE_KEY);
        *self.session.lock().unwrap() = None;
    }

    pub fn try_restore(&self) -> bool {
        let access_token = load_from_keychain(TOKEN_KEY);
        let refresh_token = load_from_keychain(REFRESH_KEY);

        if let (Some(_at), Some(rt)) = (access_token, refresh_token) {
            let url = self.supabase_url.lock().unwrap().clone();
            let key = self.supabase_anon_key.lock().unwrap().clone();

            if url.is_empty() || key.is_empty() {
                return false;
            }

            match refresh_session(&url, &key, &rt) {
                Ok(session) => {
                    save_to_keychain(TOKEN_KEY, &session.access_token);
                    save_to_keychain(REFRESH_KEY, &session.refresh_token);
                    *self.session.lock().unwrap() = Some(session);
                    true
                }
                Err(e) => {
                    log::warn!("Session restore failed: {}", e);
                    self.clear_session();
                    false
                }
            }
        } else {
            false
        }
    }

    pub fn get_supabase_config(&self) -> (String, String) {
        (
            self.supabase_url.lock().unwrap().clone(),
            self.supabase_anon_key.lock().unwrap().clone(),
        )
    }
}

// Sign in with email/password
pub fn sign_in_with_password(
    supabase_url: &str,
    anon_key: &str,
    email: &str,
    password: &str,
) -> Result<AuthSession, String> {
    let client = reqwest::blocking::Client::new();
    let resp = client
        .post(format!("{}/auth/v1/token?grant_type=password", supabase_url))
        .header("apikey", anon_key)
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "email": email,
            "password": password
        }))
        .send()
        .map_err(|e| format!("Request failed: {}", e))?;

    parse_auth_response(resp)
}

// Sign up with email/password
pub fn sign_up_with_password(
    supabase_url: &str,
    anon_key: &str,
    email: &str,
    password: &str,
) -> Result<AuthSession, String> {
    let client = reqwest::blocking::Client::new();
    let resp = client
        .post(format!("{}/auth/v1/signup", supabase_url))
        .header("apikey", anon_key)
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "email": email,
            "password": password
        }))
        .send()
        .map_err(|e| format!("Request failed: {}", e))?;

    parse_auth_response(resp)
}

/// Generate PKCE code verifier and challenge, store verifier in keychain.
fn generate_pkce() -> (String, String) {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
    use sha2::{Digest, Sha256};

    // Generate 32-byte random verifier
    let mut verifier_bytes = [0u8; 32];
    rand::RngCore::fill_bytes(&mut rand::rng(), &mut verifier_bytes);
    let verifier = URL_SAFE_NO_PAD.encode(verifier_bytes);

    // S256 challenge = base64url(sha256(verifier))
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));

    // Store verifier in keychain for later exchange
    save_to_keychain(PKCE_KEY, &verifier);

    (verifier, challenge)
}

// Get Google OAuth URL with PKCE
pub fn get_google_oauth_url(supabase_url: &str, _anon_key: &str) -> Result<String, String> {
    let redirect_to = "shogun://auth/callback";
    let (_verifier, challenge) = generate_pkce();
    let url = format!(
        "{}/auth/v1/authorize?provider=google&redirect_to={}&code_challenge={}&code_challenge_method=S256",
        supabase_url,
        urlencoding::encode(redirect_to),
        urlencoding::encode(&challenge),
    );
    Ok(url)
}

// Exchange OAuth code for session using PKCE verifier from keychain
pub fn exchange_oauth_code(
    supabase_url: &str,
    anon_key: &str,
    code: &str,
) -> Result<AuthSession, String> {
    let code_verifier = load_from_keychain(PKCE_KEY)
        .ok_or_else(|| "PKCE verifier not found. Re-initiate OAuth flow.".to_string())?;

    // Clean up verifier after retrieval
    delete_from_keychain(PKCE_KEY);

    let client = reqwest::blocking::Client::new();
    let resp = client
        .post(format!("{}/auth/v1/token?grant_type=pkce", supabase_url))
        .header("apikey", anon_key)
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "auth_code": code,
            "code_verifier": code_verifier
        }))
        .send()
        .map_err(|e| format!("Request failed: {}", e))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().unwrap_or_default();
        return Err(format!("OAuth code exchange failed ({}): {}", status, body));
    }

    parse_auth_response(resp)
}

// Set session directly from OAuth callback tokens
pub fn set_session_from_tokens(
    access_token: &str,
    refresh_token: &str,
    supabase_url: &str,
    anon_key: &str,
) -> Result<AuthSession, String> {
    let client = reqwest::blocking::Client::new();
    let resp = client
        .get(format!("{}/auth/v1/user", supabase_url))
        .header("apikey", anon_key)
        .header("Authorization", format!("Bearer {}", access_token))
        .send()
        .map_err(|e| format!("Request failed: {}", e))?;

    if !resp.status().is_success() {
        return Err("Invalid access token".into());
    }

    let body: serde_json::Value = resp.json().map_err(|e| format!("Parse error: {}", e))?;
    let user_id = body["id"].as_str().unwrap_or("").to_string();
    let email = body["email"].as_str().unwrap_or("").to_string();

    // Extract expiration from JWT (Supabase tokens are JWTs)
    let expires_at = extract_jwt_exp(access_token).unwrap_or(0);

    Ok(AuthSession {
        access_token: access_token.to_string(),
        refresh_token: refresh_token.to_string(),
        user_id,
        email,
        expires_at,
    })
}

// Refresh session
fn refresh_session(
    supabase_url: &str,
    anon_key: &str,
    refresh_token: &str,
) -> Result<AuthSession, String> {
    let client = reqwest::blocking::Client::new();
    let resp = client
        .post(format!(
            "{}/auth/v1/token?grant_type=refresh_token",
            supabase_url
        ))
        .header("apikey", anon_key)
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "refresh_token": refresh_token
        }))
        .send()
        .map_err(|e| format!("Request failed: {}", e))?;

    parse_auth_response(resp)
}

fn parse_auth_response(
    resp: reqwest::blocking::Response,
) -> Result<AuthSession, String> {
    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().unwrap_or_default();
        return Err(format!("Auth error ({}): {}", status, body));
    }

    let body: serde_json::Value = resp.json().map_err(|e| format!("Parse error: {}", e))?;

    let access_token = body["access_token"]
        .as_str()
        .ok_or("Missing access_token")?
        .to_string();
    let refresh_token = body["refresh_token"]
        .as_str()
        .ok_or("Missing refresh_token")?
        .to_string();
    let user_id = body["user"]["id"]
        .as_str()
        .ok_or("Missing user.id")?
        .to_string();
    let email = body["user"]["email"]
        .as_str()
        .unwrap_or("")
        .to_string();
    let expires_at = body["expires_at"].as_i64().unwrap_or(0);

    Ok(AuthSession {
        access_token,
        refresh_token,
        user_id,
        email,
        expires_at,
    })
}

/// Extract expiration timestamp from a JWT (without full verification).
fn extract_jwt_exp(token: &str) -> Option<i64> {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};

    let parts: Vec<&str> = token.split('.').collect();
    if parts.len() != 3 {
        return None;
    }
    let payload = URL_SAFE_NO_PAD.decode(parts[1]).ok()?;
    let json: serde_json::Value = serde_json::from_slice(&payload).ok()?;
    json["exp"].as_i64()
}

// Keychain helpers using security command (macOS)
fn save_to_keychain(key: &str, value: &str) {
    delete_from_keychain(key);

    let _ = std::process::Command::new("security")
        .args([
            "add-generic-password",
            "-a",
            SERVICE_NAME,
            "-s",
            key,
            "-w",
            value,
            "-U",
        ])
        .output();
}

fn load_from_keychain(key: &str) -> Option<String> {
    let output = std::process::Command::new("security")
        .args(["find-generic-password", "-a", SERVICE_NAME, "-s", key, "-w"])
        .output()
        .ok()?;

    if output.status.success() {
        Some(String::from_utf8_lossy(&output.stdout).trim().to_string())
    } else {
        None
    }
}

fn delete_from_keychain(key: &str) {
    let _ = std::process::Command::new("security")
        .args([
            "delete-generic-password",
            "-a",
            SERVICE_NAME,
            "-s",
            key,
        ])
        .output();
}
