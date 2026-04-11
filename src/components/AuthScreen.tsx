import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-shell";
import { useI18n } from "../i18n";

interface AuthState {
  is_authenticated: boolean;
  user_id: string | null;
  email: string | null;
}

function AuthScreen({ onAuth }: { onAuth: (state: AuthState) => void }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  // Listen for deep link OAuth callback (loaded dynamically to avoid import errors)
  useEffect(() => {
    let unlisten: (() => void) | undefined;

    (async () => {
      try {
        const { onOpenUrl } = await import("@tauri-apps/plugin-deep-link");
        unlisten = await onOpenUrl(async (urls) => {
          for (const url of urls) {
            await handleDeepLink(url);
          }
        });
      } catch {
        // deep-link plugin not available
      }
    })();

    return () => unlisten?.();
  }, []);

  const handleDeepLink = async (url: string) => {
    // Parse shogun://auth/callback#access_token=...&refresh_token=...
    const hashPart = url.split("#")[1];
    if (!hashPart) return;

    const params = new URLSearchParams(hashPart);
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");

    if (accessToken && refreshToken) {
      try {
        const state = await invoke<AuthState>("handle_oauth_callback", {
          accessToken,
          refreshToken,
        });
        if (state.is_authenticated) {
          onAuth(state);
        }
      } catch (e) {
        setError(String(e));
      }
    }
  };

  const handleGoogleSignIn = async () => {
    setError("");
    setLoading(true);
    try {
      const url = await invoke<string>("get_google_oauth_url");
      await open(url);
      // Auth will complete via deep link callback above
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);

    try {
      if (mode === "reset") {
        await handlePasswordReset();
        return;
      }

      const command = mode === "signin" ? "sign_in" : "sign_up";
      const state = await invoke<AuthState>(command, { email, password });

      if (state.is_authenticated) {
        onAuth(state);
      } else if (mode === "signup") {
        setInfo(t("auth.check_email"));
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    try {
      const { api_url } = await invoke<{ api_url: string | null }>("get_auth_state");
      if (!api_url) throw new Error("Auth not configured");

      const resp = await fetch(`${api_url}/auth/v1/recover`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: api_url.includes("supabase") ? "" : "" },
        body: JSON.stringify({ email }),
      });

      if (resp.ok) {
        setInfo(t("auth.reset_sent"));
        setError("");
      } else {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.message || "Failed to send reset email");
      }
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex h-full flex-col items-center justify-center px-12"
      style={{ background: "var(--bg-base)" }}
    >
      <div className="w-full max-w-sm">
        <h1
          className="text-center font-bold mb-1"
          style={{ fontSize: "var(--size-2xl)", letterSpacing: "0.3em", color: "var(--text-gold)", fontFamily: "var(--font-sans)" }}
        >
          SHOGUN
        </h1>
        <p
          className="text-center mb-8"
          style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}
        >
          {mode === "signin" ? t("auth.signin") : mode === "signup" ? t("auth.signup") : t("auth.reset")}
        </p>

        {/* Google OAuth — hide on reset mode */}
        {mode !== "reset" && (
          <>
            <button
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 disabled:opacity-50 mb-4"
              style={{ padding: "var(--space-md)", fontSize: "var(--size-sm)", fontWeight: 500, border: "1px solid var(--border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", background: "transparent", cursor: "pointer", transition: `opacity var(--transition-fast)` }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              {t("auth.google")}
            </button>

            <div
              className="flex items-center gap-3 mb-4"
              style={{ color: "var(--text-secondary)" }}
            >
              <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
              <span className="text-xs">{t("auth.or")}</span>
              <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
            </div>
          </>
        )}

        {/* Email/Password */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="email"
            placeholder={t("auth.email")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{
              width: "100%",
              background: "var(--bg-input)",
              padding: "var(--space-md)",
              fontSize: "var(--size-sm)",
              color: "var(--text-primary)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              outline: "none",
              fontFamily: "var(--font-sans)",
              transition: `border-color var(--transition-fast)`,
            }}
            onFocus={(e) => (e.currentTarget.style.borderColor = "var(--gold-dim)")}
            onBlur={(e) => (e.currentTarget.style.borderColor = "var(--border)")}
          />
          {mode !== "reset" && (
            <input
              type="password"
              placeholder={t("auth.password")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              style={{
                width: "100%",
                background: "var(--bg-input)",
                padding: "var(--space-md)",
                fontSize: "var(--size-sm)",
                color: "var(--text-primary)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
                outline: "none",
                fontFamily: "var(--font-sans)",
                transition: `border-color var(--transition-fast)`,
              }}
              onFocus={(e) => (e.currentTarget.style.borderColor = "var(--gold-dim)")}
              onBlur={(e) => (e.currentTarget.style.borderColor = "var(--border)")}
            />
          )}

          {error && (
            <p className="text-xs px-1" style={{ color: "#ff4444" }}>
              {error}
            </p>
          )}
          {info && (
            <p style={{ fontSize: "var(--size-xs)", paddingLeft: 4, color: "var(--status-active)" }}>
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="disabled:opacity-50"
            style={{
              width: "100%",
              padding: "var(--space-md)",
              fontSize: "var(--size-sm)",
              fontWeight: 600,
              letterSpacing: "0.06em",
              background: "var(--gold)",
              color: "var(--bg-base)",
              border: "none",
              borderRadius: "var(--radius-md)",
              cursor: "pointer",
              fontFamily: "var(--font-sans)",
              transition: `opacity var(--transition-fast)`,
            }}
          >
            {loading
              ? "..."
              : mode === "reset"
                ? t("auth.reset_btn")
                : mode === "signin"
                  ? t("auth.signin_btn")
                  : t("auth.signup_btn")}
          </button>
        </form>

        <div className="mt-4 text-center space-y-2">
          {mode === "signin" && (
            <button
              onClick={() => { setMode("reset"); setError(""); setInfo(""); }}
              className="block mx-auto"
              style={{ fontSize: "var(--size-xs)", color: "var(--text-gold)", background: "none", border: "none", cursor: "pointer", transition: `opacity var(--transition-fast)` }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.7")}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
            >
              {t("auth.forgot")}
            </button>
          )}
          <button
            onClick={() => {
              setMode(mode === "signup" ? "signin" : mode === "reset" ? "signin" : "signup");
              setError("");
              setInfo("");
            }}
            style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", background: "none", border: "none", cursor: "pointer", transition: `opacity var(--transition-fast)` }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.7")}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
          >
            {mode === "signin"
              ? t("auth.no_account")
              : t("auth.has_account")}
          </button>
        </div>

        <div className="mt-8 text-center">
          <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>
            {t("auth.trial")}
          </p>
          <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginTop: 4 }}>
            {t("auth.byok")}
          </p>
        </div>
      </div>
    </div>
  );
}

export default AuthScreen;
