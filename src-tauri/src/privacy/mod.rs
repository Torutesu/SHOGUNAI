use regex::Regex;
use std::sync::LazyLock;

// --- Private/Incognito window detection ---

const PRIVATE_WINDOW_INDICATORS: &[&str] = &[
    "Private Browsing",   // Safari
    "Incognito",          // Chrome
    "Private Window",     // Firefox
    "InPrivate",          // Edge
    "プライベートブラウズ", // Safari (Japanese)
];

/// Check if a window title indicates private/incognito browsing
pub fn is_private_window(window_title: &str) -> bool {
    let title_lower = window_title.to_lowercase();
    PRIVATE_WINDOW_INDICATORS
        .iter()
        .any(|indicator| title_lower.contains(&indicator.to_lowercase()))
}

// --- Sensitive data patterns ---

// Credit card: requires Luhn-plausible sequences (4 groups of 4 digits, or 13-19 digits with common separators)
static CREDIT_CARD_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"\b(?:4[0-9]{3}|5[1-5][0-9]{2}|3[47][0-9]{2}|6(?:011|5[0-9]{2}))[-\s]?[0-9]{4}[-\s]?[0-9]{4}[-\s]?[0-9]{1,7}\b").unwrap()
});

// SSN: with or without dashes
static SSN_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"\b(?:\d{3}-\d{2}-\d{4}|\d{9}(?!\d))\b").unwrap()
});

static MY_NUMBER_RE: LazyLock<Regex> = LazyLock::new(|| {
    // Japanese My Number (マイナンバー) - 12 digits
    Regex::new(r"\b\d{4}\s?\d{4}\s?\d{4}\b").unwrap()
});

static EMAIL_PASSWORD_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)(?:password|passwd|secret|token|api[_-]?key|private[_-]?key|auth[_-]?token)\s*[:=]\s*\S+").unwrap()
});

// API keys: OpenAI, Anthropic, GitHub, Slack, AWS, Google, Stripe
static API_KEY_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(concat!(
        r"(?:",
        r"sk-[a-zA-Z0-9]{20,}",           // OpenAI / generic
        r"|sk-ant-[a-zA-Z0-9_-]{20,}",    // Anthropic
        r"|ghp_[a-zA-Z0-9]{36}",           // GitHub PAT
        r"|gho_[a-zA-Z0-9]{36}",           // GitHub OAuth
        r"|github_pat_[a-zA-Z0-9_]{20,}",  // GitHub fine-grained PAT
        r"|xox[bpsa]-[a-zA-Z0-9-]+",       // Slack
        r"|AKIA[0-9A-Z]{16}",              // AWS Access Key
        r"|AIza[a-zA-Z0-9_-]{35}",         // Google API Key
        r"|sk_live_[a-zA-Z0-9]{20,}",      // Stripe live
        r"|sk_test_[a-zA-Z0-9]{20,}",      // Stripe test
        r"|pk_live_[a-zA-Z0-9]{20,}",      // Stripe publishable
        r")",
    ))
    .unwrap()
});

// JWT tokens (three base64url segments separated by dots)
static JWT_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"\beyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\b").unwrap()
});

// Database connection strings
static DB_URL_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)(?:postgres|mysql|mongodb|redis)(?:ql)?://[^\s]+").unwrap()
});

// AWS Secret Access Key (40 char base64)
static AWS_SECRET_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)(?:aws[_-]?secret[_-]?access[_-]?key|secret[_-]?key)\s*[:=]\s*[A-Za-z0-9/+=]{40}").unwrap()
});

/// Mask sensitive data in captured text
pub fn mask_sensitive_data(text: &str) -> String {
    let mut result = text.to_string();

    // Credit card numbers → [CARD ****]
    result = CREDIT_CARD_RE
        .replace_all(&result, "[CARD ****]")
        .to_string();

    // SSN → [SSN ****]
    result = SSN_RE.replace_all(&result, "[SSN ****]").to_string();

    // My Number → [MY_NUMBER ****]
    result = MY_NUMBER_RE
        .replace_all(&result, "[MY_NUMBER ****]")
        .to_string();

    // Password/secret fields → [CREDENTIAL REDACTED]
    result = EMAIL_PASSWORD_RE
        .replace_all(&result, "[CREDENTIAL REDACTED]")
        .to_string();

    // AWS secret keys → [AWS_SECRET ****]
    result = AWS_SECRET_RE
        .replace_all(&result, "[AWS_SECRET ****]")
        .to_string();

    // API keys → [API_KEY ****]
    result = API_KEY_RE
        .replace_all(&result, "[API_KEY ****]")
        .to_string();

    // JWT tokens → [JWT ****]
    result = JWT_RE
        .replace_all(&result, "[JWT ****]")
        .to_string();

    // Database URLs → [DB_URL ****]
    result = DB_URL_RE
        .replace_all(&result, "[DB_URL ****]")
        .to_string();

    result
}

/// Check if text contains any sensitive data
pub fn contains_sensitive_data(text: &str) -> bool {
    CREDIT_CARD_RE.is_match(text)
        || SSN_RE.is_match(text)
        || MY_NUMBER_RE.is_match(text)
        || EMAIL_PASSWORD_RE.is_match(text)
        || API_KEY_RE.is_match(text)
        || JWT_RE.is_match(text)
        || DB_URL_RE.is_match(text)
        || AWS_SECRET_RE.is_match(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_private_window_detection() {
        assert!(is_private_window("Google — Private Browsing — Safari"));
        assert!(is_private_window("New Incognito Tab — Chrome"));
        assert!(is_private_window("Mozilla Firefox — Private Window"));
        assert!(is_private_window("Edge — InPrivate"));
        assert!(is_private_window("Safari — プライベートブラウズ"));
        assert!(!is_private_window("Google — Safari"));
        assert!(!is_private_window("GitHub — Chrome"));
    }

    #[test]
    fn test_credit_card_masking() {
        let text = "Card: 4111 1111 1111 1111 expiry 12/25";
        let masked = mask_sensitive_data(text);
        assert!(masked.contains("[CARD ****]"));
        assert!(!masked.contains("4111"));
    }

    #[test]
    fn test_credit_card_no_false_positive_phone() {
        // Phone numbers should NOT be masked as credit cards
        let text = "Call me at 090-1234-5678";
        let masked = mask_sensitive_data(text);
        assert!(!masked.contains("[CARD ****]"));
        assert!(masked.contains("090-1234-5678"));
    }

    #[test]
    fn test_ssn_masking_with_dashes() {
        let text = "SSN: 123-45-6789";
        let masked = mask_sensitive_data(text);
        assert!(masked.contains("[SSN ****]"));
        assert!(!masked.contains("123-45-6789"));
    }

    #[test]
    fn test_ssn_masking_without_dashes() {
        let text = "SSN is 123456789 here";
        let masked = mask_sensitive_data(text);
        assert!(masked.contains("[SSN ****]"));
    }

    #[test]
    fn test_password_masking() {
        let text = "password: my_secret_pass123";
        let masked = mask_sensitive_data(text);
        assert!(masked.contains("[CREDENTIAL REDACTED]"));
        assert!(!masked.contains("my_secret_pass123"));
    }

    #[test]
    fn test_api_key_masking() {
        let text = "API key is sk-abcdefghijklmnopqrstuvwxyz1234";
        let masked = mask_sensitive_data(text);
        assert!(masked.contains("[API_KEY ****]"));
        assert!(!masked.contains("sk-abcdefghij"));
    }

    #[test]
    fn test_aws_key_masking() {
        let text = "access key AKIAIOSFODNN7EXAMPLE and done";
        let masked = mask_sensitive_data(text);
        assert!(masked.contains("[API_KEY ****]"));
    }

    #[test]
    fn test_stripe_key_masking() {
        let text = "stripe key sk_test_FAKEKEYFORTESTING12345678";
        let masked = mask_sensitive_data(text);
        assert!(masked.contains("[API_KEY ****]"));
    }

    #[test]
    fn test_jwt_masking() {
        let text = "token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";
        let masked = mask_sensitive_data(text);
        assert!(masked.contains("[JWT ****]"));
    }

    #[test]
    fn test_db_url_masking() {
        let text = "DATABASE_URL=postgres://user:pass@host:5432/db";
        let masked = mask_sensitive_data(text);
        assert!(masked.contains("[DB_URL ****]"));
    }

    #[test]
    fn test_normal_text_unchanged() {
        let text = "Just a normal meeting note about Q4 planning";
        assert_eq!(mask_sensitive_data(text), text);
        assert!(!contains_sensitive_data(text));
    }
}
