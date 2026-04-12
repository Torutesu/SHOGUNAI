use serde::Deserialize;

/// Embedding service: generates vector embeddings using the user's API keys.
/// Supports OpenAI text-embedding-3-small (1536 dims) and Google text-embedding-004.

pub struct EmbeddingService {
    provider: String,
    api_key: String,
}

#[derive(Deserialize)]
struct OpenAIEmbeddingResponse {
    data: Vec<OpenAIEmbeddingData>,
}

#[derive(Deserialize)]
struct OpenAIEmbeddingData {
    embedding: Vec<f32>,
}

#[derive(Deserialize)]
struct GoogleEmbeddingResponse {
    embedding: Option<GoogleEmbeddingValues>,
}

#[derive(Deserialize)]
struct GoogleEmbeddingValues {
    values: Vec<f32>,
}

impl EmbeddingService {
    /// Create from user's settings. Prefers OpenAI for embedding quality.
    pub fn from_settings(settings: &crate::settings::Settings) -> Option<Self> {
        // Try OpenAI first (best embedding model), then Google
        for provider_name in &["openai", "google"] {
            if let Some(cfg) = settings.api_keys.iter().find(|k| k.provider == *provider_name && k.enabled && !k.key.is_empty()) {
                return Some(Self { provider: cfg.provider.clone(), api_key: cfg.key.clone() });
            }
        }
        None
    }

    pub fn embed(&self, text: &str) -> Result<Vec<f32>, String> {
        let truncated = if text.len() > 8000 { &text[..8000] } else { text };

        match self.provider.as_str() {
            "openai" => self.embed_openai(truncated),
            "google" => self.embed_google(truncated),
            _ => Err("Unknown embedding provider".into()),
        }
    }

    pub fn embed_batch(&self, texts: &[String]) -> Result<Vec<Vec<f32>>, String> {
        // For simplicity, call embed() for each text sequentially
        texts.iter().map(|t| self.embed(t)).collect()
    }

    fn embed_openai(&self, text: &str) -> Result<Vec<f32>, String> {
        let client = reqwest::blocking::Client::new();
        let resp = client
            .post("https://api.openai.com/v1/embeddings")
            .header("Authorization", format!("Bearer {}", self.api_key))
            .header("Content-Type", "application/json")
            .json(&serde_json::json!({
                "model": "text-embedding-3-small",
                "input": text
            }))
            .send()
            .map_err(|e| format!("OpenAI embedding request failed: {}", e))?;

        if !resp.status().is_success() {
            return Err(format!("OpenAI embedding API error: {}", resp.status()));
        }

        let data: OpenAIEmbeddingResponse = resp
            .json()
            .map_err(|e| format!("OpenAI embedding parse error: {}", e))?;

        data.data
            .into_iter()
            .next()
            .map(|d| d.embedding)
            .ok_or_else(|| "No embedding returned".into())
    }

    fn embed_google(&self, text: &str) -> Result<Vec<f32>, String> {
        let client = reqwest::blocking::Client::new();
        let url = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key={}",
            self.api_key
        );
        let resp = client
            .post(&url)
            .header("Content-Type", "application/json")
            .json(&serde_json::json!({
                "content": { "parts": [{ "text": text }] }
            }))
            .send()
            .map_err(|e| format!("Google embedding request failed: {}", e))?;

        if !resp.status().is_success() {
            return Err(format!("Google embedding API error: {}", resp.status()));
        }

        let data: GoogleEmbeddingResponse = resp
            .json()
            .map_err(|e| format!("Google embedding parse error: {}", e))?;

        data.embedding
            .map(|e| e.values)
            .ok_or_else(|| "No embedding returned".into())
    }

    pub fn model_name(&self) -> &str {
        match self.provider.as_str() {
            "openai" => "text-embedding-3-small",
            "google" => "text-embedding-004",
            _ => "unknown",
        }
    }
}
