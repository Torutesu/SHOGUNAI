import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-shell";
import { useI18n } from "../i18n";

type Step = "welcome" | "demo" | "permissions" | "screen_recording" | "apikey" | "ready";
const STEPS: Step[] = ["welcome", "demo", "permissions", "screen_recording", "apikey", "ready"];

function OnboardingScreen({ onContinue }: { onContinue: () => void }) {
  const { t } = useI18n();
  const [step, setStep] = useState<Step>("welcome");
  const [checking, setChecking] = useState(false);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [accessGranted, setAccessGranted] = useState(false);
  const [screenRecordingGranted, setScreenRecordingGranted] = useState(false);
  const [screenPollTimedOut, setScreenPollTimedOut] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [apiProvider, setApiProvider] = useState<"anthropic" | "openai" | "google">("anthropic");
  const [keySaved, setKeySaved] = useState(false);
  const [demoPhase, setDemoPhase] = useState(0);

  const currentIndex = STEPS.indexOf(step);
  const progress = ((currentIndex + 1) / STEPS.length) * 100;

  const goNext = () => {
    const next = STEPS[currentIndex + 1];
    if (next) setStep(next);
  };

  const goTo = (s: Step) => setStep(s);

  const skipToApp = () => {
    invoke("toggle_capture").catch(() => {});
    onContinue();
  };

  // Check accessibility
  const checkAccess = async () => {
    setChecking(true);
    const granted = await invoke<boolean>("check_accessibility");
    setChecking(false);
    setAccessGranted(granted);
    if (granted) goNext();
  };

  // Poll for accessibility on permissions step
  useEffect(() => {
    if (step !== "permissions") return;
    let attempts = 0;
    const interval = setInterval(async () => {
      attempts++;
      const granted = await invoke<boolean>("check_accessibility");
      if (granted) {
        setAccessGranted(granted);
        clearInterval(interval);
        goNext();
      } else if (attempts >= 30) {
        clearInterval(interval);
        setPollTimedOut(true);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [step]);

  // Poll for screen recording on screen_recording step
  useEffect(() => {
    if (step !== "screen_recording") return;
    let attempts = 0;
    setScreenPollTimedOut(false);
    const interval = setInterval(async () => {
      attempts++;
      const granted = await invoke<boolean>("check_screen_recording").catch(() => false);
      if (granted) {
        setScreenRecordingGranted(true);
        clearInterval(interval);
        goNext();
      } else if (attempts >= 30) {
        clearInterval(interval);
        setScreenPollTimedOut(true);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [step]);

  // Demo animation
  useEffect(() => {
    if (step !== "demo") return;
    setDemoPhase(0);
    const timers = [
      setTimeout(() => setDemoPhase(1), 800),
      setTimeout(() => setDemoPhase(2), 3200),
      setTimeout(() => setDemoPhase(3), 5500),
    ];
    return () => timers.forEach(clearTimeout);
  }, [step]);

  // Save API key
  const handleSaveKey = async () => {
    if (!apiKeyInput.trim()) return;
    try {
      await invoke("set_api_key", { provider: apiProvider, key: apiKeyInput.trim() });
      setKeySaved(true);
    } catch { /* ignore */ }
  };

  return (
    <div
      className="flex h-full flex-col"
      style={{ background: "var(--bg-base)" }}
    >
      {/* Progress bar */}
      <div style={{ width: "100%", height: 2, background: "var(--border)" }}>
        <div
          style={{
            height: "100%",
            background: "var(--gold)",
            width: `${progress}%`,
            transition: `width var(--transition-slow)`,
          }}
        />
      </div>

      {/* Step dots + Skip */}
      <div
        className="flex items-center justify-between"
        style={{ padding: "var(--space-sm) var(--space-lg)" }}
      >
        <div className="flex" style={{ gap: "var(--space-sm)" }}>
          {STEPS.map((s, i) => (
            <button
              key={s}
              onClick={() => goTo(s)}
              style={{
                height: 6,
                width: step === s ? 24 : 8,
                background: i <= currentIndex ? "var(--gold)" : "var(--border)",
                borderRadius: "var(--radius-full)",
                border: "none",
                cursor: "pointer",
                transition: `width var(--transition-normal), background var(--transition-normal)`,
              }}
            />
          ))}
        </div>
        {step !== "ready" && (
          <button
            onClick={skipToApp}
            style={{
              fontSize: "var(--size-xs)",
              color: "var(--text-secondary)",
              background: "none",
              border: "none",
              cursor: "pointer",
              transition: `opacity var(--transition-fast)`,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.6")}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
          >
            {t("onboard.skip_all")}
          </button>
        )}
      </div>

      {/* Content area */}
      <div className="flex-1 flex flex-col items-center justify-center overflow-y-auto" style={{ padding: "0 var(--space-xl)" }}>

        {/* ── STEP 1: Welcome ── */}
        {step === "welcome" && (
          <div className="animate-fadeIn" style={{ maxWidth: 440, textAlign: "center" }}>
            {/* Logo mark */}
            <div
              style={{
                margin: "0 auto var(--space-lg)",
                width: 56,
                height: 56,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "1.5px solid var(--gold)",
                borderRadius: "var(--radius-md)",
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ color: "var(--gold)" }}>
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.5" />
                <line x1="12" y1="2" x2="12" y2="8" stroke="currentColor" strokeWidth="1.5" />
                <line x1="12" y1="16" x2="12" y2="22" stroke="currentColor" strokeWidth="1.5" />
                <line x1="2" y1="12" x2="8" y2="12" stroke="currentColor" strokeWidth="1.5" />
                <line x1="16" y1="12" x2="22" y2="12" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </div>

            <h1
              style={{
                fontSize: "var(--size-2xl)",
                fontWeight: 700,
                letterSpacing: "0.3em",
                color: "var(--text-gold)",
                marginBottom: "var(--space-xs)",
                fontFamily: "var(--font-sans)",
              }}
            >
              SHOGUN
            </h1>
            <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)", marginBottom: "var(--space-xs)" }}>
              {t("onboard.tagline")}
            </p>
            <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginBottom: "var(--space-xl)" }}>
              {t("onboard.desc")}
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)", marginBottom: "var(--space-xl)", textAlign: "left" }}>
              <Feature title={t("onboard.feature_memory")} desc={t("onboard.feature_memory_desc")} />
              <Feature title={t("onboard.feature_agent")} desc={t("onboard.feature_agent_desc")} />
              <Feature title={t("onboard.feature_byok")} desc={t("onboard.feature_byok_desc")} />
            </div>

            <PrimaryButton onClick={goNext} label={t("onboard.get_started")} />
          </div>
        )}

        {/* ── STEP 2: Demo Preview ── */}
        {step === "demo" && (
          <div className="animate-fadeIn" style={{ maxWidth: 520, width: "100%", textAlign: "center" }}>
            <h2
              style={{
                fontSize: "var(--size-xl)",
                fontWeight: 700,
                letterSpacing: "0.2em",
                color: "var(--text-gold)",
                marginBottom: "var(--space-xs)",
                fontFamily: "var(--font-sans)",
              }}
            >
              {t("onboard.demo_title")}
            </h2>
            <p style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", marginBottom: "var(--space-lg)" }}>
              {t("onboard.demo_desc")}
            </p>

            {/* Mini demo window */}
            <div
              style={{
                textAlign: "left",
                overflow: "hidden",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-lg)",
                background: "var(--bg-surface)",
                boxShadow: "var(--shadow-lg)",
              }}
            >
              {/* Window chrome */}
              <div
                className="flex items-center"
                style={{
                  gap: "var(--space-sm)",
                  padding: "10px var(--space-md)",
                  borderBottom: "1px solid var(--border)",
                  background: "var(--bg-base)",
                }}
              >
                <span style={{ width: 10, height: 10, borderRadius: "var(--radius-full)", background: "#FF5F57" }} />
                <span style={{ width: 10, height: 10, borderRadius: "var(--radius-full)", background: "#FEBC2E" }} />
                <span style={{ width: 10, height: 10, borderRadius: "var(--radius-full)", background: "#28C840" }} />
                <span
                  style={{
                    fontSize: "var(--size-xs)",
                    color: "var(--text-gold)",
                    letterSpacing: "0.15em",
                    fontWeight: 600,
                    marginLeft: "var(--space-sm)",
                  }}
                >
                  SHOGUN
                </span>
              </div>

              <div style={{ padding: "var(--space-md)", minHeight: 220, display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
                {/* Phase 1: Captures flowing in */}
                {demoPhase >= 1 && (
                  <div className="animate-slideUp">
                    <div className="flex items-center" style={{ gap: "var(--space-sm)", marginBottom: "var(--space-sm)" }}>
                      <span className="animate-pulse" style={{ width: 6, height: 6, borderRadius: "var(--radius-full)", background: "var(--status-active)" }} />
                      <span style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>{t("onboard.demo_capture")}</span>
                    </div>
                    {["Slack \u2014 #product", "Google Docs \u2014 Q2 Plan", "Chrome \u2014 Stripe Dashboard"].map((item, i) => (
                      <div
                        key={item}
                        className="animate-fadeIn"
                        style={{
                          padding: "var(--space-sm) 0",
                          borderBottom: "1px solid var(--border-subtle)",
                          fontSize: "var(--size-xs)",
                          animationDelay: `${i * 300}ms`,
                          animationFillMode: "both",
                        }}
                      >
                        <span style={{ color: "var(--text-gold)", fontWeight: 500 }}>{item.split(" \u2014 ")[0]}</span>
                        <span style={{ color: "var(--text-secondary)" }}> \u2014 {item.split(" \u2014 ")[1]}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Phase 2: Search */}
                {demoPhase >= 2 && (
                  <div className="animate-slideUp">
                    <div
                      className="flex items-center"
                      style={{
                        gap: "var(--space-sm)",
                        padding: "var(--space-sm) var(--space-md)",
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius-md)",
                        background: "var(--bg-input)",
                        marginBottom: "var(--space-sm)",
                      }}
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: "var(--text-secondary)" }}>
                        <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
                      </svg>
                      <span style={{ fontSize: "var(--size-xs)", color: "var(--text-primary)" }}>"pricing decision"</span>
                    </div>
                    <div style={{ fontSize: "var(--size-xs)", padding: "var(--space-xs) 0", color: "var(--text-secondary)" }}>
                      <span style={{ color: "var(--text-gold)" }}>Slack</span> \u2014 Sarah: Q2 pricing stays at $49/mo
                      <span style={{ color: "var(--status-active)", marginLeft: 4 }}>\u2713</span>
                    </div>
                    <div style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>
                      {t("onboard.demo_search")}
                    </div>
                  </div>
                )}

                {/* Phase 3: Agent digest */}
                {demoPhase >= 3 && (
                  <div className="animate-slideUp">
                    <div
                      style={{
                        padding: "var(--space-md)",
                        border: "1px solid var(--gold-dim)",
                        borderRadius: "var(--radius-md)",
                        background: "var(--gold-glow)",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "var(--size-xs)",
                          fontWeight: 600,
                          letterSpacing: "0.1em",
                          color: "var(--text-gold)",
                          marginBottom: "var(--space-sm)",
                        }}
                      >
                        MORNING DIGEST
                      </div>
                      <div style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: 4 }}>
                        <span>23 emails processed</span>
                        <span>3 follow-ups drafted</span>
                        <span style={{ color: "var(--status-warn)" }}>1 urgent flag</span>
                      </div>
                      <div style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginTop: "var(--space-sm)" }}>
                        {t("onboard.demo_agent")}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div style={{ marginTop: "var(--space-lg)" }}>
              <PrimaryButton onClick={goNext} label={t("onboard.next")} />
            </div>
          </div>
        )}

        {/* ── STEP 3: Accessibility Permission ── */}
        {step === "permissions" && (
          <div className="animate-fadeIn" style={{ maxWidth: 440, textAlign: "center" }}>
            <div
              style={{
                margin: "0 auto var(--space-lg)",
                width: 64,
                height: 64,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "1.5px solid var(--gold)",
                borderRadius: "var(--radius-md)",
              }}
            >
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--gold)" }}>
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </div>

            <h2
              style={{
                fontSize: "var(--size-xl)",
                fontWeight: 700,
                letterSpacing: "0.2em",
                color: "var(--text-gold)",
                marginBottom: "var(--space-xs)",
                fontFamily: "var(--font-sans)",
              }}
            >
              {t("onboard.perm_title")}
            </h2>
            <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)", marginBottom: "var(--space-lg)" }}>
              {t("onboard.perm_desc")}
            </p>

            <div
              style={{
                marginBottom: "var(--space-lg)",
                padding: "var(--space-md)",
                textAlign: "left",
                fontSize: "var(--size-xs)",
                lineHeight: 1.6,
                background: "var(--bg-surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
              }}
            >
              <p style={{ color: "var(--text-primary)", fontWeight: 600, marginBottom: "var(--space-sm)" }}>
                {t("onboard.perm_how")}
              </p>
              <ol style={{ paddingLeft: "var(--space-md)", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: 4 }}>
                <li>{t("onboard.perm_step1")}</li>
                <li>{t("onboard.perm_step2")}</li>
                <li>{t("onboard.perm_step3")}</li>
              </ol>
              <p style={{ color: "var(--text-secondary)", marginTop: "var(--space-md)" }}>
                {t("onboard.perm_local")}
              </p>
            </div>

            {pollTimedOut && (
              <div
                style={{
                  marginBottom: "var(--space-md)",
                  padding: "var(--space-md)",
                  fontSize: "var(--size-xs)",
                  textAlign: "left",
                  background: "var(--gold-glow)",
                  color: "var(--text-gold)",
                  border: "1px solid var(--gold-dim)",
                  borderRadius: "var(--radius-md)",
                }}
              >
                {t("onboard.perm_timeout")}
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
              <PrimaryButton
                onClick={() => {
                  open("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility");
                }}
                label={t("onboard.perm_open")}
              />
              <SecondaryButton
                onClick={checkAccess}
                label={checking ? t("onboard.perm_checking") : t("onboard.perm_check")}
              />
              <button
                onClick={goNext}
                style={{
                  padding: "var(--space-sm)",
                  fontSize: "var(--size-xs)",
                  color: "var(--text-secondary)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  transition: `opacity var(--transition-fast)`,
                }}
                onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.6")}
                onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
              >
                {t("onboard.skip")}
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 3.5: Screen Recording Permission ── */}
        {step === "screen_recording" && (
          <div className="animate-fadeIn" style={{ maxWidth: 440, textAlign: "center" }}>
            <div
              style={{
                margin: "0 auto var(--space-lg)",
                width: 64,
                height: 64,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "1.5px solid var(--gold)",
                borderRadius: "var(--radius-md)",
              }}
            >
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--gold)" }}>
                <rect x="2" y="3" width="20" height="14" rx="2" />
                <line x1="8" y1="21" x2="16" y2="21" />
                <line x1="12" y1="17" x2="12" y2="21" />
              </svg>
            </div>

            <h2
              style={{
                fontSize: "var(--size-xl)",
                fontWeight: 700,
                letterSpacing: "0.2em",
                color: "var(--text-gold)",
                marginBottom: "var(--space-xs)",
                fontFamily: "var(--font-sans)",
              }}
            >
              {t("onboard.screen_title" as any) || "SCREEN RECORDING"}
            </h2>
            <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)", marginBottom: "var(--space-lg)" }}>
              {t("onboard.screen_desc" as any) || "SHOGUN needs Screen Recording access to capture what's on your screen."}
            </p>

            <div
              style={{
                marginBottom: "var(--space-lg)",
                padding: "var(--space-md)",
                textAlign: "left",
                fontSize: "var(--size-xs)",
                lineHeight: 1.6,
                background: "var(--bg-surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
              }}
            >
              <p style={{ color: "var(--text-primary)", fontWeight: 600, marginBottom: "var(--space-sm)" }}>
                How to enable:
              </p>
              <ol style={{ paddingLeft: "var(--space-md)", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: 4 }}>
                <li>Open System Settings &gt; Privacy & Security &gt; Screen Recording</li>
                <li>Find SHOGUN in the list and toggle it on</li>
                <li>You may need to restart SHOGUN after enabling</li>
              </ol>
              <p style={{ color: "var(--text-secondary)", marginTop: "var(--space-md)" }}>
                Screen content is processed locally and never sent to external servers without your consent.
              </p>
            </div>

            {screenPollTimedOut && (
              <div
                style={{
                  marginBottom: "var(--space-md)",
                  padding: "var(--space-md)",
                  fontSize: "var(--size-xs)",
                  textAlign: "left",
                  background: "var(--gold-glow)",
                  color: "var(--text-gold)",
                  border: "1px solid var(--gold-dim)",
                  borderRadius: "var(--radius-md)",
                }}
              >
                Screen Recording permission not detected yet. You can skip and enable it later in System Settings.
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
              <PrimaryButton
                onClick={() => {
                  open("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture");
                }}
                label={t("onboard.screen_open" as any) || "Open System Settings"}
              />
              <SecondaryButton
                onClick={async () => {
                  setChecking(true);
                  const granted = await invoke<boolean>("check_screen_recording").catch(() => false);
                  setChecking(false);
                  setScreenRecordingGranted(granted);
                  if (granted) goNext();
                }}
                label={checking ? (t("onboard.perm_checking") || "Checking...") : (t("onboard.screen_check" as any) || "I've enabled it")}
              />
              <button
                onClick={goNext}
                style={{
                  padding: "var(--space-sm)",
                  fontSize: "var(--size-xs)",
                  color: "var(--text-secondary)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  transition: `opacity var(--transition-fast)`,
                }}
                onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.6")}
                onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
              >
                {t("onboard.skip")}
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 4: API Key ── */}
        {step === "apikey" && (
          <div className="animate-fadeIn" style={{ maxWidth: 440, width: "100%", textAlign: "center" }}>
            <div
              style={{
                margin: "0 auto var(--space-lg)",
                width: 64,
                height: 64,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "1.5px solid var(--gold)",
                borderRadius: "var(--radius-md)",
              }}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--gold)" }}>
                <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
              </svg>
            </div>

            <h2
              style={{
                fontSize: "var(--size-xl)",
                fontWeight: 700,
                letterSpacing: "0.2em",
                color: "var(--text-gold)",
                marginBottom: "var(--space-xs)",
                fontFamily: "var(--font-sans)",
              }}
            >
              {t("onboard.key_title")}
            </h2>
            <p style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", marginBottom: "var(--space-lg)" }}>
              {t("onboard.key_desc")}
            </p>

            <div style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
              {/* Provider select */}
              <div className="flex" style={{ gap: "var(--space-sm)" }}>
                {([
                  { id: "anthropic" as const, label: "Claude" },
                  { id: "openai" as const, label: "GPT" },
                  { id: "google" as const, label: "Gemini" },
                ] as const).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setApiProvider(p.id)}
                    style={{
                      flex: 1,
                      padding: "var(--space-sm)",
                      fontSize: "var(--size-xs)",
                      fontWeight: 600,
                      letterSpacing: "0.06em",
                      borderRadius: "var(--radius-md)",
                      background: apiProvider === p.id ? "var(--gold)" : "transparent",
                      color: apiProvider === p.id ? "var(--bg-base)" : "var(--text-secondary)",
                      border: `1px solid ${apiProvider === p.id ? "var(--gold)" : "var(--border)"}`,
                      cursor: "pointer",
                      transition: `all var(--transition-fast)`,
                      fontFamily: "var(--font-sans)",
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Key input */}
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={apiProvider === "anthropic" ? "sk-ant-..." : apiProvider === "openai" ? "sk-..." : "AI..."}
                style={{
                  width: "100%",
                  background: "var(--bg-input)",
                  padding: "var(--space-md)",
                  fontSize: "var(--size-sm)",
                  fontFamily: "var(--font-mono)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  outline: "none",
                  transition: `border-color var(--transition-fast)`,
                }}
                onFocus={(e) => (e.currentTarget.style.borderColor = "var(--gold-dim)")}
                onBlur={(e) => (e.currentTarget.style.borderColor = "var(--border)")}
              />

              {keySaved && (
                <p style={{ fontSize: "var(--size-xs)", color: "var(--status-active)" }}>
                  \u2713 {t("common.saved")}
                </p>
              )}
            </div>

            <div style={{ marginTop: "var(--space-lg)", display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
              <PrimaryButton
                onClick={async () => {
                  if (apiKeyInput.trim()) await handleSaveKey();
                  goNext();
                }}
                label={apiKeyInput.trim() ? t("onboard.next") : t("onboard.skip")}
              />
              <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>
                {t("onboard.key_later")}
              </p>
            </div>
          </div>
        )}

        {/* ── STEP 5: Ready ── */}
        {step === "ready" && (
          <div className="animate-fadeIn" style={{ maxWidth: 440, textAlign: "center" }}>
            <div
              style={{
                margin: "0 auto var(--space-lg)",
                width: 64,
                height: 64,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "var(--gold)",
                borderRadius: "var(--radius-md)",
                boxShadow: "var(--shadow-glow)",
              }}
            >
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ color: "var(--bg-base)" }}>
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>

            <h2
              style={{
                fontSize: "var(--size-xl)",
                fontWeight: 700,
                letterSpacing: "0.2em",
                color: "var(--text-gold)",
                marginBottom: "var(--space-xs)",
                fontFamily: "var(--font-sans)",
              }}
            >
              {t("onboard.ready_title")}
            </h2>
            <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)", marginBottom: "var(--space-xs)" }}>
              {t("onboard.ready_desc")}
            </p>
            <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginBottom: "var(--space-xl)" }}>
              {t("onboard.ready_hint")}
            </p>

            {/* Setup summary */}
            <div
              style={{
                marginBottom: "var(--space-xl)",
                padding: "var(--space-md)",
                textAlign: "left",
                fontSize: "var(--size-xs)",
                background: "var(--bg-surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-sm)",
              }}
            >
              <div className="flex items-center justify-between">
                <span style={{ color: "var(--text-secondary)" }}>Accessibility</span>
                <span style={{ color: accessGranted ? "var(--status-active)" : "var(--text-disabled)", fontWeight: 500 }}>
                  {accessGranted ? "\u2713 Enabled" : "\u2014 Skipped"}
                </span>
              </div>
              <div style={{ height: 1, background: "var(--border-subtle)" }} />
              <div className="flex items-center justify-between">
                <span style={{ color: "var(--text-secondary)" }}>Screen Recording</span>
                <span style={{ color: screenRecordingGranted ? "var(--status-active)" : "var(--text-disabled)", fontWeight: 500 }}>
                  {screenRecordingGranted ? "\u2713 Enabled" : "\u2014 Skipped"}
                </span>
              </div>
              <div style={{ height: 1, background: "var(--border-subtle)" }} />
              <div className="flex items-center justify-between">
                <span style={{ color: "var(--text-secondary)" }}>API Key</span>
                <span style={{ color: keySaved ? "var(--status-active)" : "var(--text-disabled)", fontWeight: 500 }}>
                  {keySaved ? "\u2713 Configured" : "\u2014 Not set"}
                </span>
              </div>
            </div>

            <PrimaryButton
              onClick={() => {
                invoke("toggle_capture").catch(() => {});
                onContinue();
              }}
              label={t("onboard.done")}
            />
          </div>
        )}
      </div>
    </div>
  );
}

// ── Shared sub-components ──

function PrimaryButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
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
      onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.85")}
      onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
    >
      {label}
    </button>
  );
}

function SecondaryButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      style={{
        width: "100%",
        padding: "var(--space-md)",
        fontSize: "var(--size-sm)",
        fontWeight: 500,
        letterSpacing: "0.06em",
        background: "transparent",
        color: "var(--text-secondary)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-md)",
        cursor: "pointer",
        fontFamily: "var(--font-sans)",
        transition: `all var(--transition-fast)`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = "var(--gold-dim)";
        e.currentTarget.style.color = "var(--text-primary)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = "var(--border)";
        e.currentTarget.style.color = "var(--text-secondary)";
      }}
    >
      {label}
    </button>
  );
}

function Feature({ title, desc }: { title: string; desc: string }) {
  return (
    <div
      className="flex"
      style={{
        gap: "var(--space-md)",
        padding: "var(--space-md)",
        background: "var(--bg-surface)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-md)",
        transition: `background var(--transition-fast)`,
      }}
    >
      <span
        style={{
          marginTop: 6,
          width: 6,
          height: 6,
          borderRadius: "var(--radius-full)",
          background: "var(--gold)",
          flexShrink: 0,
        }}
      />
      <div>
        <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)" }}>
          {title}
        </p>
        <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginTop: 2 }}>
          {desc}
        </p>
      </div>
    </div>
  );
}

export default OnboardingScreen;
