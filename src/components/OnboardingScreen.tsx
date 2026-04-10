import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-shell";
import { useI18n } from "../i18n";

type Step = "welcome" | "demo" | "permissions" | "apikey" | "ready";
const STEPS: Step[] = ["welcome", "demo", "permissions", "apikey", "ready"];

function OnboardingScreen({ onContinue }: { onContinue: () => void }) {
  const { t } = useI18n();
  const [step, setStep] = useState<Step>("welcome");
  const [checking, setChecking] = useState(false);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [accessGranted, setAccessGranted] = useState(false);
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

  // Demo animation
  useEffect(() => {
    if (step !== "demo") return;
    const timers = [
      setTimeout(() => setDemoPhase(1), 1000),
      setTimeout(() => setDemoPhase(2), 3500),
      setTimeout(() => setDemoPhase(3), 6000),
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
      style={{ background: "var(--bg-primary)" }}
    >
      {/* Progress bar */}
      <div className="w-full h-0.5" style={{ background: "var(--border)" }}>
        <div
          className="h-full transition-all duration-500"
          style={{ background: "var(--accent)", width: `${progress}%` }}
        />
      </div>

      {/* Step dots + Skip */}
      <div className="flex items-center justify-between px-6 py-3">
        <div className="flex gap-2">
          {STEPS.map((s, i) => (
            <button
              key={s}
              onClick={() => goTo(s)}
              className="h-1.5 transition-all"
              style={{
                width: step === s ? 24 : 8,
                background: i <= currentIndex ? "var(--accent)" : "var(--border)",
              }}
            />
          ))}
        </div>
        {step !== "ready" && (
          <button
            onClick={skipToApp}
            className="text-xs transition-opacity hover:opacity-70"
            style={{ color: "var(--text-secondary)" }}
          >
            {t("onboard.skip_all")}
          </button>
        )}
      </div>

      {/* Content area */}
      <div className="flex-1 flex flex-col items-center justify-center px-12 overflow-y-auto">

        {/* ── STEP 1: Welcome ── */}
        {step === "welcome" && (
          <div className="max-w-md text-center animate-fadeIn">
            <h1
              className="text-4xl font-bold tracking-[0.3em] mb-2"
              style={{ color: "var(--accent)", fontFamily: "'Bebas Neue', sans-serif" }}
            >
              SHOGUN
            </h1>
            <p className="text-sm mb-1" style={{ color: "var(--text-primary)" }}>
              {t("onboard.tagline")}
            </p>
            <p className="text-xs mb-8" style={{ color: "var(--text-secondary)" }}>
              {t("onboard.desc")}
            </p>

            <div className="space-y-3 mb-8 text-left">
              <Feature title={t("onboard.feature_memory")} desc={t("onboard.feature_memory_desc")} />
              <Feature title={t("onboard.feature_agent")} desc={t("onboard.feature_agent_desc")} />
              <Feature title={t("onboard.feature_byok")} desc={t("onboard.feature_byok_desc")} />
            </div>

            <button
              onClick={goNext}
              className="w-full py-3 text-sm font-medium tracking-wider transition-opacity hover:opacity-90"
              style={{ background: "var(--accent)", color: "var(--bg-primary)" }}
            >
              {t("onboard.get_started")}
            </button>
          </div>
        )}

        {/* ── STEP 2: Demo Preview ── */}
        {step === "demo" && (
          <div className="max-w-lg w-full text-center animate-fadeIn">
            <h2
              className="text-2xl font-bold tracking-[0.2em] mb-2"
              style={{ color: "var(--accent)", fontFamily: "'Bebas Neue', sans-serif" }}
            >
              {t("onboard.demo_title")}
            </h2>
            <p className="text-sm mb-8" style={{ color: "var(--text-secondary)" }}>
              {t("onboard.demo_desc")}
            </p>

            {/* Mini demo animation */}
            <div
              className="text-left mx-auto overflow-hidden"
              style={{ border: "1px solid var(--border)", background: "var(--bg-secondary)", maxWidth: 480 }}
            >
              {/* Fake app header */}
              <div className="flex items-center gap-2 px-4 py-2.5" style={{ borderBottom: "1px solid var(--border)" }}>
                <span className="h-2 w-2" style={{ background: "#ff4444" }} />
                <span className="h-2 w-2" style={{ background: "#ffbd2e" }} />
                <span className="h-2 w-2" style={{ background: "#4CAF50" }} />
                <span className="text-[10px] ml-2" style={{ color: "var(--text-secondary)", fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "2px" }}>SHOGUN</span>
              </div>

              <div className="p-4 space-y-3" style={{ minHeight: 200 }}>
                {/* Phase 1: Captures flowing in */}
                {demoPhase >= 1 && (
                  <div className="animate-fadeIn">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="h-1.5 w-1.5 animate-pulse" style={{ background: "#4CAF50" }} />
                      <span className="text-[10px]" style={{ color: "var(--text-secondary)" }}>{t("onboard.demo_capture")}</span>
                    </div>
                    {["Slack — #product", "Google Docs — Q2 Plan", "Chrome — Stripe Dashboard"].map((item, i) => (
                      <div
                        key={item}
                        className="py-1.5 text-[11px] animate-fadeIn"
                        style={{ borderBottom: "1px solid var(--border)", color: "var(--text-primary)", animationDelay: `${i * 400}ms`, animationFillMode: "both" }}
                      >
                        <span style={{ color: "var(--accent)", fontSize: 10 }}>{item.split(" — ")[0]}</span>
                        <span style={{ color: "var(--text-secondary)" }}> — {item.split(" — ")[1]}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Phase 2: Search */}
                {demoPhase >= 2 && (
                  <div className="animate-fadeIn mt-4">
                    <div
                      className="flex items-center gap-2 px-3 py-2 mb-2"
                      style={{ border: "1px solid var(--border)", background: "var(--bg-primary)" }}
                    >
                      <span className="text-[11px]" style={{ color: "var(--text-primary)" }}>🔍 "pricing decision"</span>
                    </div>
                    <div className="text-[10px] py-1.5" style={{ color: "var(--text-secondary)" }}>
                      <span style={{ color: "var(--accent)" }}>Slack</span> — Sarah: Q2 pricing stays at $49/mo ✓
                    </div>
                    <div className="text-[10px]" style={{ color: "var(--text-secondary)" }}>
                      {t("onboard.demo_search")}
                    </div>
                  </div>
                )}

                {/* Phase 3: Agent */}
                {demoPhase >= 3 && (
                  <div className="animate-fadeIn mt-4">
                    <div
                      className="p-3"
                      style={{ border: "1px solid var(--accent)", background: "rgba(200,169,110,0.05)" }}
                    >
                      <div className="text-[10px] font-bold tracking-wider mb-2" style={{ color: "var(--accent)" }}>MORNING DIGEST</div>
                      <div className="text-[10px] space-y-1" style={{ color: "var(--text-secondary)" }}>
                        <div>📧 23 emails processed</div>
                        <div>✍️ 3 follow-ups drafted</div>
                        <div>🚨 1 urgent flag</div>
                      </div>
                      <div className="text-[10px] mt-2" style={{ color: "var(--text-secondary)" }}>
                        {t("onboard.demo_agent")}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-3 mt-8">
              <button
                onClick={goNext}
                className="flex-1 py-3 text-sm font-medium tracking-wider transition-opacity hover:opacity-90"
                style={{ background: "var(--accent)", color: "var(--bg-primary)" }}
              >
                {t("onboard.next")}
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 3: Accessibility Permission ── */}
        {step === "permissions" && (
          <div className="max-w-md text-center animate-fadeIn">
            <div
              className="mx-auto mb-6 flex h-16 w-16 items-center justify-center"
              style={{ border: "2px solid var(--accent)" }}
            >
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--accent)" }}>
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </div>

            <h2
              className="text-2xl font-bold tracking-[0.2em] mb-2"
              style={{ color: "var(--accent)", fontFamily: "'Bebas Neue', sans-serif" }}
            >
              {t("onboard.perm_title")}
            </h2>
            <p className="text-sm mb-6" style={{ color: "var(--text-primary)" }}>
              {t("onboard.perm_desc")}
            </p>

            <div
              className="mb-6 p-4 text-left text-xs leading-relaxed"
              style={{ background: "var(--bg-secondary)", border: "1px solid var(--border)" }}
            >
              <p className="mb-2" style={{ color: "var(--text-primary)" }}>
                <strong>{t("onboard.perm_how")}</strong>
              </p>
              <ol className="list-decimal pl-4 space-y-1" style={{ color: "var(--text-secondary)" }}>
                <li>{t("onboard.perm_step1")}</li>
                <li>{t("onboard.perm_step2")}</li>
                <li>{t("onboard.perm_step3")}</li>
              </ol>
              <p className="mt-3" style={{ color: "var(--text-secondary)" }}>
                {t("onboard.perm_local")}
              </p>
            </div>

            {pollTimedOut && (
              <div
                className="mb-4 p-3 text-xs text-left"
                style={{ background: "rgba(255,200,100,0.1)", color: "var(--accent)", border: "1px solid rgba(200,169,110,0.3)" }}
              >
                {t("onboard.perm_timeout")}
              </div>
            )}

            <div className="space-y-2">
              <button
                onClick={() => {
                  open("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility");
                }}
                className="w-full py-3 text-sm font-medium tracking-wider transition-opacity hover:opacity-90"
                style={{ background: "var(--accent)", color: "var(--bg-primary)" }}
              >
                {t("onboard.perm_open")}
              </button>
              <button
                onClick={checkAccess}
                className="w-full py-3 text-sm tracking-wider transition-opacity hover:opacity-70"
                style={{ color: "var(--text-secondary)", border: "1px solid var(--border)" }}
              >
                {checking ? t("onboard.perm_checking") : t("onboard.perm_check")}
              </button>
              <button
                onClick={goNext}
                className="w-full py-2 text-xs transition-opacity hover:opacity-70"
                style={{ color: "var(--text-secondary)" }}
              >
                {t("onboard.skip")}
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 4: API Key ── */}
        {step === "apikey" && (
          <div className="max-w-md w-full text-center animate-fadeIn">
            <div
              className="mx-auto mb-6 flex h-16 w-16 items-center justify-center"
              style={{ border: "2px solid var(--accent)" }}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--accent)" }}>
                <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
              </svg>
            </div>

            <h2
              className="text-2xl font-bold tracking-[0.2em] mb-2"
              style={{ color: "var(--accent)", fontFamily: "'Bebas Neue', sans-serif" }}
            >
              {t("onboard.key_title")}
            </h2>
            <p className="text-sm mb-6" style={{ color: "var(--text-secondary)" }}>
              {t("onboard.key_desc")}
            </p>

            <div className="text-left space-y-4">
              {/* Provider select */}
              <div className="flex gap-2">
                {([
                  { id: "anthropic" as const, label: "Claude" },
                  { id: "openai" as const, label: "GPT" },
                  { id: "google" as const, label: "Gemini" },
                ] as const).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setApiProvider(p.id)}
                    className="flex-1 py-2 text-xs font-medium tracking-wider"
                    style={{
                      background: apiProvider === p.id ? "var(--accent)" : "transparent",
                      color: apiProvider === p.id ? "var(--bg-primary)" : "var(--text-secondary)",
                      border: "1px solid var(--border)",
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
                className="w-full bg-transparent px-4 py-3 text-sm outline-none"
                style={{ color: "var(--text-primary)", border: "1px solid var(--border)" }}
              />

              {keySaved && (
                <p className="text-xs" style={{ color: "var(--accent)" }}>
                  ✓ {t("common.saved")}
                </p>
              )}
            </div>

            <div className="space-y-2 mt-6">
              <button
                onClick={async () => {
                  if (apiKeyInput.trim()) await handleSaveKey();
                  goNext();
                }}
                className="w-full py-3 text-sm font-medium tracking-wider transition-opacity hover:opacity-90"
                style={{ background: "var(--accent)", color: "var(--bg-primary)" }}
              >
                {apiKeyInput.trim() ? t("onboard.next") : t("onboard.skip")}
              </button>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {t("onboard.key_later")}
              </p>
            </div>
          </div>
        )}

        {/* ── STEP 5: Ready ── */}
        {step === "ready" && (
          <div className="max-w-md text-center animate-fadeIn">
            <div
              className="mx-auto mb-6 flex h-16 w-16 items-center justify-center"
              style={{ background: "var(--accent)" }}
            >
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: "var(--bg-primary)" }}>
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>

            <h2
              className="text-2xl font-bold tracking-[0.2em] mb-2"
              style={{ color: "var(--accent)", fontFamily: "'Bebas Neue', sans-serif" }}
            >
              {t("onboard.ready_title")}
            </h2>
            <p className="text-sm mb-2" style={{ color: "var(--text-primary)" }}>
              {t("onboard.ready_desc")}
            </p>
            <p className="text-xs mb-8" style={{ color: "var(--text-secondary)" }}>
              {t("onboard.ready_hint")}
            </p>

            {/* Setup summary */}
            <div
              className="mb-8 p-4 text-left text-xs space-y-2"
              style={{ background: "var(--bg-secondary)", border: "1px solid var(--border)" }}
            >
              <div className="flex items-center justify-between">
                <span style={{ color: "var(--text-secondary)" }}>Accessibility</span>
                <span style={{ color: accessGranted ? "var(--accent)" : "var(--text-secondary)" }}>
                  {accessGranted ? "✓ Enabled" : "— Skipped"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: "var(--text-secondary)" }}>API Key</span>
                <span style={{ color: keySaved ? "var(--accent)" : "var(--text-secondary)" }}>
                  {keySaved ? "✓ Configured" : "— Not set"}
                </span>
              </div>
            </div>

            <button
              onClick={() => {
                invoke("toggle_capture").catch(() => {});
                onContinue();
              }}
              className="w-full py-3 text-sm font-medium tracking-wider transition-opacity hover:opacity-90"
              style={{ background: "var(--accent)", color: "var(--bg-primary)" }}
            >
              {t("onboard.done")}
            </button>
          </div>
        )}
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeIn {
          animation: fadeIn 0.5s ease both;
        }
      `}</style>
    </div>
  );
}

function Feature({ title, desc }: { title: string; desc: string }) {
  return (
    <div
      className="flex gap-3 p-3"
      style={{ background: "var(--bg-secondary)", border: "1px solid var(--border)" }}
    >
      <span
        className="mt-0.5 inline-block h-1.5 w-1.5 flex-shrink-0"
        style={{ background: "var(--accent)" }}
      />
      <div>
        <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
          {title}
        </p>
        <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
          {desc}
        </p>
      </div>
    </div>
  );
}

export default OnboardingScreen;
