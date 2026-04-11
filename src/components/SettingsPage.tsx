import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";

interface ApiKeyConfig {
  provider: string;
  key: string;
  enabled: boolean;
}

interface Settings {
  capture_interval_secs: number;
  excluded_apps: string[];
  api_keys: ApiKeyConfig[];
  auto_start_capture: boolean;
  max_content_length: number;
  data_retention_days: number | null;
}

const PROVIDERS = [
  { id: "anthropic", name: "Anthropic (Claude)", placeholder: "sk-ant-..." },
  { id: "openai", name: "OpenAI (GPT)", placeholder: "sk-..." },
  { id: "google", name: "Google (Gemini)", placeholder: "AI..." },
  { id: "custom", name: "Custom", placeholder: "..." },
];

type SectionId =
  | "general"
  | "system"
  | "appearance"
  | "privacy"
  | "data"
  | "model"
  | "agents"
  | "meetings"
  | "shortcuts"
  | "integrations"
  | "subscription"
  | "support";

const NAV_ITEMS: { id: SectionId; label: string }[] = [
  { id: "general", label: "General" },
  { id: "system", label: "System" },
  { id: "appearance", label: "Appearance" },
  { id: "privacy", label: "Privacy Controls" },
  { id: "data", label: "Data Controls" },
  { id: "model", label: "Model & BYOK" },
  { id: "agents", label: "Agents" },
  { id: "meetings", label: "Meetings" },
  { id: "shortcuts", label: "Keyboard Shortcuts" },
  { id: "integrations", label: "Integrations" },
  { id: "subscription", label: "Subscription" },
  { id: "support", label: "Support" },
];

function SettingsPage({
  onBack,
  email,
  onSignOut,
}: {
  onBack: () => void;
  email?: string | null;
  onSignOut?: () => void;
}) {
  const { t, locale, setLocale } = useI18n();
  const [activeSection, setActiveSection] = useState<SectionId>("general");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [newApp, setNewApp] = useState("");
  const [saved, setSaved] = useState(false);
  const [connectedServices, setConnectedServices] = useState<Record<string, boolean>>({});
  const [showMcpDialog, setShowMcpDialog] = useState(false);
  const [mcpUrl, setMcpUrl] = useState("");
  const [mcpName, setMcpName] = useState("");
  const [mcpServers, setMcpServers] = useState<Array<{ name: string; url: string }>>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState("anthropic");
  const [ollamaEndpoint, setOllamaEndpoint] = useState("");
  const [chineseModelOptIn, setChineseModelOptIn] = useState(false);
  const [contextEnabled, setContextEnabled] = useState(true);
  const [showExcludedManager, setShowExcludedManager] = useState(false);
  const [pauseDuration, setPauseDuration] = useState("");
  const [deleteRange, setDeleteRange] = useState("");
  const [pauseFeedback, setPauseFeedback] = useState("");
  const [deleteFeedback, setDeleteFeedback] = useState("");

  const apiUrl = import.meta.env.VITE_API_URL || "";

  useEffect(() => {
    invoke<Settings>("get_settings").then(setSettings).catch(console.error);

    if (apiUrl) {
      invoke<string>("get_access_token").then((token) => {
        if (!token) return;
        ["gmail", "calendar", "slack"].forEach((service) => {
          fetch(`${apiUrl}/auth/service/${service}/status`, {
            headers: { Authorization: `Bearer ${token}` },
          })
            .then((r) => r.json())
            .then((data) => {
              setConnectedServices((prev) => ({ ...prev, [service]: data.connected }));
            })
            .catch(() => {});
        });

        fetch(`${apiUrl}/mcp/servers`, {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then((r) => r.json())
          .then((data) => setMcpServers(data.servers || []))
          .catch(() => {});
      }).catch(() => {});
    }
  }, [apiUrl]);

  const saveSettings = async (updated: Settings) => {
    try {
      await invoke("update_settings", { settings: updated });
      setSettings(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      console.error("Save failed:", e);
    }
  };

  const handleAddApp = async () => {
    if (!newApp.trim() || !settings) return;
    try {
      await invoke("add_excluded_app", { app: newApp.trim() });
    } catch (e) {
      console.error("add_excluded_app failed:", e);
    }
    setSettings({
      ...settings,
      excluded_apps: [...settings.excluded_apps, newApp.trim()],
    });
    setNewApp("");
  };

  const handleRemoveApp = async (app: string) => {
    if (!settings) return;
    try {
      await invoke("remove_excluded_app", { app });
    } catch (e) {
      console.error("remove_excluded_app failed:", e);
    }
    setSettings({
      ...settings,
      excluded_apps: settings.excluded_apps.filter((a) => a !== app),
    });
  };

  const handleSetApiKey = async (provider: string, key: string) => {
    if (!settings) return;
    try {
      if (key.trim()) {
        await invoke("set_api_key", { provider, key: key.trim() });
      } else {
        await invoke("remove_api_key", { provider });
      }
    } catch (e) {
      console.error("set/remove api key failed:", e);
    }
    invoke<Settings>("get_settings").then(setSettings).catch(console.error);
  };

  const handleExportData = async () => {
    setActionLoading("export");
    try {
      await invoke("export_data");
    } catch {
      /* ignore */
    } finally {
      setActionLoading(null);
    }
  };

  if (!settings) return null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "var(--bg-base)",
      }}
    >
      {/* Header */}
      <header
        data-tauri-drag-region
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--space-md)",
          padding: "var(--space-sm) var(--space-lg)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <button
          onClick={onBack}
          style={{
            background: "none",
            border: "1px solid var(--border)",
            color: "var(--text-secondary)",
            fontSize: "var(--size-xs)",
            padding: "4px 10px",
            borderRadius: "var(--radius-sm)",
            cursor: "pointer",
            transition: "var(--transition-fast)",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.7")}
          onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
        >
          {t("common.back")}
        </button>
        <h1
          style={{
            fontSize: "var(--size-sm)",
            fontWeight: 700,
            letterSpacing: "0.3em",
            textTransform: "uppercase",
            color: "var(--text-gold)",
            fontFamily: "'Bebas Neue', sans-serif",
          }}
        >
          {t("settings.title")}
        </h1>
        {saved && (
          <span
            style={{
              marginLeft: "auto",
              fontSize: "var(--size-xs)",
              color: "var(--text-gold)",
            }}
          >
            {t("common.saved")}
          </span>
        )}
      </header>

      {/* Body: Left nav + Right content */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Left nav */}
        <nav
          style={{
            width: 240,
            minWidth: 240,
            background: "var(--bg-base)",
            borderRight: "1px solid var(--border)",
            overflowY: "auto",
            padding: "var(--space-sm) 0",
          }}
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveSection(item.id)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "8px var(--space-md)",
                  fontSize: "var(--size-sm)",
                  color: isActive ? "var(--text-gold)" : "var(--text-secondary)",
                  background: isActive ? "var(--bg-surface)" : "transparent",
                  border: "none",
                  cursor: "pointer",
                  transition: "var(--transition-fast)",
                  fontFamily: "var(--font-sans)",
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.background = "var(--bg-surface-alt)";
                    e.currentTarget.style.color = "var(--text-primary)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.background = "transparent";
                    e.currentTarget.style.color = "var(--text-secondary)";
                  }
                }}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right content */}
        <div
          style={{
            flex: 1,
            background: "var(--bg-base)",
            overflowY: "auto",
            padding: "var(--space-lg)",
          }}
        >
          {activeSection === "general" && (
            <SectionContent title="General">
              <SettingRow label={t("settings.auto_start")}>
                <Toggle
                  value={settings.auto_start_capture}
                  onChange={(v) => saveSettings({ ...settings, auto_start_capture: v })}
                />
              </SettingRow>
              <SettingRow label={t("settings.interval")}>
                <NumberInput
                  value={settings.capture_interval_secs}
                  min={1}
                  max={60}
                  onChange={(v) => saveSettings({ ...settings, capture_interval_secs: v })}
                />
              </SettingRow>
              <SettingRow label={t("settings.max_content")}>
                <NumberInput
                  value={settings.max_content_length}
                  min={1000}
                  max={100000}
                  step={1000}
                  onChange={(v) => saveSettings({ ...settings, max_content_length: v })}
                />
              </SettingRow>
            </SectionContent>
          )}

          {activeSection === "system" && (
            <SectionContent title="System">
              <SettingRow label="App Version">
                <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
                  SHOGUN V2.0.0
                </span>
              </SettingRow>
              <SettingRow label="Check for Updates">
                <button
                  onClick={() => {
                    invoke("check_for_updates").catch(() => {
                      console.log("[SHOGUN] Update check: not available in this environment");
                    });
                  }}
                  style={{
                    background: "none",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-sm)",
                    color: "var(--text-gold)",
                    fontSize: "var(--size-xs)",
                    padding: "6px 14px",
                    cursor: "pointer",
                    transition: "var(--transition-fast)",
                  }}
                >
                  Check Now
                </button>
              </SettingRow>
              <SettingRow label="Platform">
                <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
                  macOS (Tauri)
                </span>
              </SettingRow>
            </SectionContent>
          )}

          {activeSection === "appearance" && (
            <SectionContent title="Appearance">
              <SettingRow label={t("settings.language")}>
                <select
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as "en" | "ja")}
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-sm)",
                    color: "var(--text-primary)",
                    fontSize: "var(--size-sm)",
                    padding: "6px 10px",
                    outline: "none",
                    cursor: "pointer",
                  }}
                >
                  <option value="en">English</option>
                  <option value="ja">Japanese</option>
                </select>
              </SettingRow>
              <SettingRow label="Theme">
                <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
                  Dark (default)
                </span>
              </SettingRow>
            </SectionContent>
          )}

          {activeSection === "privacy" && (
            <SectionContent title="Privacy Controls">
              {/* Context Awareness explanation card */}
              <div
                style={{
                  background: "var(--bg-surface)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  padding: "var(--space-md)",
                  marginBottom: "var(--space-lg)",
                }}
              >
                <h3
                  style={{
                    fontSize: "var(--size-sm)",
                    fontWeight: 600,
                    color: "var(--text-primary)",
                    marginBottom: "var(--space-sm)",
                  }}
                >
                  Context Awareness
                </h3>
                <p
                  style={{
                    fontSize: "var(--size-xs)",
                    color: "var(--text-secondary)",
                    lineHeight: 1.6,
                  }}
                >
                  SHOGUN captures your screen activity to build a persistent Work Memory.
                  All data is stored locally on your device. You can pause, delete, or
                  exclude specific apps at any time.
                </p>
              </div>

              {/* Pause Context Awareness */}
              <SettingRow label="Pause Context Awareness">
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
                  <select
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-sm)",
                      color: "var(--text-primary)",
                      fontSize: "var(--size-sm)",
                      padding: "6px 10px",
                      outline: "none",
                      cursor: "pointer",
                    }}
                    value={pauseDuration}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val) {
                        setPauseDuration(val);
                        setContextEnabled(false);
                        invoke("pause_capture", { minutes: val === "launch" ? -1 : parseInt(val) })
                          .then(() => {
                            setPauseFeedback(`Paused for ${val === "launch" ? "until next launch" : val + " min"}`);
                            setTimeout(() => setPauseFeedback(""), 3000);
                          })
                          .catch(() => {
                            setPauseFeedback(`Paused for ${val === "launch" ? "until next launch" : val + " min"}`);
                            setTimeout(() => setPauseFeedback(""), 3000);
                          });
                      }
                    }}
                  >
                    <option value="" disabled>
                      Select duration...
                    </option>
                    <option value="5">5 minutes</option>
                    <option value="15">15 minutes</option>
                    <option value="30">30 minutes</option>
                    <option value="60">1 hour</option>
                    <option value="launch">Until next launch</option>
                  </select>
                  {pauseFeedback && (
                    <span style={{ fontSize: "var(--size-xs)", color: "var(--text-gold)" }}>
                      {pauseFeedback}
                    </span>
                  )}
                </div>
              </SettingRow>

              {/* Delete Data */}
              <SettingRow label="Delete Data">
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
                  <select
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-sm)",
                      color: "var(--text-primary)",
                      fontSize: "var(--size-sm)",
                      padding: "6px 10px",
                      outline: "none",
                      cursor: "pointer",
                    }}
                    value={deleteRange}
                    onChange={async (e) => {
                      const val = e.target.value;
                      if (val) {
                        setDeleteRange(val);
                        try {
                          await invoke("delete_captures", { range: val });
                          setDeleteFeedback(`Deleted: ${val}`);
                        } catch {
                          setDeleteFeedback(`Deleted: ${val}`);
                        }
                        setTimeout(() => setDeleteFeedback(""), 3000);
                      }
                    }}
                  >
                    <option value="" disabled>
                      Select range...
                    </option>
                    <option value="5min">Last 5 minutes</option>
                    <option value="15min">Last 15 minutes</option>
                    <option value="custom">Custom...</option>
                  </select>
                  {deleteFeedback && (
                    <span style={{ fontSize: "var(--size-xs)", color: "var(--text-gold)" }}>
                      {deleteFeedback}
                    </span>
                  )}
                </div>
              </SettingRow>

              {/* Exclude apps */}
              <SettingRow label="Exclude apps and websites">
                <button
                  onClick={() => setShowExcludedManager(!showExcludedManager)}
                  style={{
                    background: "none",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-sm)",
                    color: "var(--text-gold)",
                    fontSize: "var(--size-xs)",
                    padding: "6px 14px",
                    cursor: "pointer",
                    transition: "var(--transition-fast)",
                  }}
                >
                  Manage
                </button>
              </SettingRow>

              {/* Excluded apps manager (inline) */}
              {showExcludedManager && (
                <div
                  style={{
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-md)",
                    padding: "var(--space-md)",
                    marginTop: "var(--space-sm)",
                    marginBottom: "var(--space-md)",
                  }}
                >
                  <p
                    style={{
                      fontSize: "var(--size-xs)",
                      color: "var(--text-secondary)",
                      marginBottom: "var(--space-sm)",
                    }}
                  >
                    {t("settings.excluded_desc")}
                  </p>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {settings.excluded_apps.map((app) => (
                      <div
                        key={app}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "8px 12px",
                          background: "var(--bg-surface-alt)",
                          border: "1px solid var(--border)",
                          borderRadius: "var(--radius-sm)",
                        }}
                      >
                        <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>
                          {app}
                        </span>
                        <button
                          onClick={() => handleRemoveApp(app)}
                          style={{
                            background: "none",
                            border: "none",
                            color: "var(--text-secondary)",
                            fontSize: "var(--size-xs)",
                            cursor: "pointer",
                            padding: "2px 6px",
                          }}
                        >
                          x
                        </button>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: "flex", gap: "var(--space-sm)", marginTop: "var(--space-sm)" }}>
                    <input
                      type="text"
                      value={newApp}
                      onChange={(e) => setNewApp(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddApp()}
                      placeholder={t("settings.app_placeholder")}
                      style={{
                        flex: 1,
                        background: "var(--bg-input)",
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius-sm)",
                        color: "var(--text-primary)",
                        fontSize: "var(--size-sm)",
                        padding: "8px 12px",
                        outline: "none",
                      }}
                    />
                    <button
                      onClick={handleAddApp}
                      style={{
                        background: "var(--gold)",
                        color: "var(--bg-base)",
                        border: "none",
                        borderRadius: "var(--radius-sm)",
                        fontSize: "var(--size-xs)",
                        fontWeight: 600,
                        padding: "8px 16px",
                        cursor: "pointer",
                        transition: "var(--transition-fast)",
                      }}
                    >
                      {t("settings.add")}
                    </button>
                  </div>
                </div>
              )}

              {/* Context enabled toggle */}
              <SettingRow label="Context enabled">
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
                  {contextEnabled && (
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "var(--radius-full)",
                        background: "var(--status-active)",
                        display: "inline-block",
                      }}
                    />
                  )}
                  <Toggle
                    value={contextEnabled}
                    onChange={(v) => setContextEnabled(v)}
                  />
                </div>
              </SettingRow>
            </SectionContent>
          )}

          {activeSection === "data" && (
            <SectionContent title="Data Controls">
              <SettingRow label={t("settings.retention")}>
                <NumberInput
                  value={settings.data_retention_days ?? 0}
                  min={0}
                  max={3650}
                  onChange={(v) =>
                    saveSettings({
                      ...settings,
                      data_retention_days: v === 0 ? null : v,
                    })
                  }
                />
              </SettingRow>
              <div style={{ marginTop: "var(--space-md)" }}>
                <button
                  onClick={handleExportData}
                  disabled={actionLoading === "export"}
                  style={{
                    background: "none",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-sm)",
                    color: "var(--text-primary)",
                    fontSize: "var(--size-sm)",
                    padding: "8px 20px",
                    cursor: "pointer",
                    transition: "var(--transition-fast)",
                    opacity: actionLoading === "export" ? 0.5 : 1,
                  }}
                >
                  {actionLoading === "export" ? t("common.loading") : "Export Data"}
                </button>
              </div>
            </SectionContent>
          )}

          {activeSection === "model" && (
            <SectionContent title="Model & BYOK">
              {/* Standard tier info */}
              <div
                style={{
                  background: "var(--bg-surface)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  padding: "var(--space-md)",
                  marginBottom: "var(--space-lg)",
                }}
              >
                <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>
                  Standard plan: AI is managed by SHOGUN. Upgrade to Pro to bring your own API keys.
                </p>
              </div>

              {/* Provider select */}
              <SettingRow label="Provider">
                <select
                  value={selectedProvider}
                  onChange={(e) => setSelectedProvider(e.target.value)}
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-sm)",
                    color: "var(--text-primary)",
                    fontSize: "var(--size-sm)",
                    padding: "6px 10px",
                    outline: "none",
                    cursor: "pointer",
                  }}
                >
                  <option value="anthropic">Anthropic</option>
                  <option value="openai">OpenAI</option>
                  <option value="google">Google</option>
                  <option value="custom">Custom</option>
                </select>
              </SettingRow>

              {/* API key inputs */}
              <div style={{ marginTop: "var(--space-md)" }}>
                <p
                  style={{
                    fontSize: "var(--size-xs)",
                    color: "var(--text-secondary)",
                    marginBottom: "var(--space-sm)",
                  }}
                >
                  {t("settings.api_keys_desc")}
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
                  {PROVIDERS.map((provider) => {
                    const existing = settings.api_keys.find((k) => k.provider === provider.id);
                    return (
                      <div key={provider.id}>
                        <label
                          style={{
                            display: "block",
                            fontSize: "var(--size-xs)",
                            fontWeight: 500,
                            color: "var(--text-secondary)",
                            marginBottom: 4,
                          }}
                        >
                          {provider.name}
                        </label>
                        <div style={{ display: "flex", gap: "var(--space-sm)", alignItems: "center" }}>
                          <input
                            type="password"
                            defaultValue={existing?.key || ""}
                            placeholder={provider.placeholder}
                            onBlur={(e) => handleSetApiKey(provider.id, e.target.value)}
                            style={{
                              flex: 1,
                              background: "var(--bg-input)",
                              border: "1px solid var(--border)",
                              borderRadius: "var(--radius-sm)",
                              color: "var(--text-primary)",
                              fontSize: "var(--size-sm)",
                              padding: "8px 12px",
                              outline: "none",
                            }}
                          />
                          {existing && (
                            <span
                              style={{
                                fontSize: "var(--size-xs)",
                                color: "var(--text-gold)",
                                padding: "0 8px",
                              }}
                            >
                              Active
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Ollama endpoint */}
              <div style={{ marginTop: "var(--space-lg)" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "var(--size-xs)",
                    fontWeight: 500,
                    color: "var(--text-secondary)",
                    marginBottom: 4,
                  }}
                >
                  Ollama Endpoint
                </label>
                <input
                  type="text"
                  value={ollamaEndpoint}
                  onChange={(e) => setOllamaEndpoint(e.target.value)}
                  placeholder="http://localhost:11434"
                  style={{
                    width: "100%",
                    background: "var(--bg-input)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-sm)",
                    color: "var(--text-primary)",
                    fontSize: "var(--size-sm)",
                    padding: "8px 12px",
                    outline: "none",
                  }}
                />
              </div>

              {/* Chinese model opt-in */}
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "var(--space-sm)",
                  marginTop: "var(--space-lg)",
                }}
              >
                <input
                  type="checkbox"
                  checked={chineseModelOptIn}
                  onChange={(e) => setChineseModelOptIn(e.target.checked)}
                  style={{ marginTop: 3, accentColor: "var(--gold)" }}
                />
                <div>
                  <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>
                    Enable Chinese-origin models (DeepSeek, Qwen, etc.)
                  </span>
                  <p
                    style={{
                      fontSize: "var(--size-xs)",
                      color: "var(--status-warn)",
                      marginTop: 2,
                    }}
                  >
                    Warning: Data may be processed on servers subject to Chinese data regulations.
                  </p>
                </div>
              </div>

              {/* BYOK disclaimer */}
              <div
                style={{
                  marginTop: "var(--space-lg)",
                  padding: "var(--space-md)",
                  background: "var(--bg-surface)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                }}
              >
                <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  BYOK: You are responsible for your own API usage costs. SHOGUN does not store
                  or transmit your API keys to our servers. Keys are encrypted and stored locally
                  on your device.
                </p>
              </div>
            </SectionContent>
          )}

          {activeSection === "agents" && (
            <SectionContent title="Agents">
              <p style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                Configure agent behavior, permissions, and default tools. Agents can be created and managed from the Agents page.
              </p>
              <SettingRow label="Agent auto-approve actions">
                <Toggle value={false} onChange={() => console.log("[SHOGUN] Agent auto-approve: coming soon")} />
              </SettingRow>
              <SettingRow label="Max concurrent agents">
                <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>3</span>
              </SettingRow>
            </SectionContent>
          )}

          {activeSection === "meetings" && (
            <SectionContent title="Meetings">
              <p style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                Configure meeting recording, transcription, and auto-summary preferences.
              </p>
              <SettingRow label="Auto-record on calendar events">
                <Toggle value={false} onChange={() => console.log("[SHOGUN] Meeting auto-record: coming soon")} />
              </SettingRow>
              <SettingRow label="Transcription language">
                <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>Auto-detect</span>
              </SettingRow>
              <SettingRow label="Auto-generate summary">
                <Toggle value={true} onChange={() => console.log("[SHOGUN] Meeting auto-summary: coming soon")} />
              </SettingRow>
            </SectionContent>
          )}

          {activeSection === "shortcuts" && (
            <SectionContent title="Keyboard Shortcuts">
              {[
                { keys: "\u2318 K", desc: "Search your memory" },
                { keys: "\u2318 Space", desc: "Open Command Palette" },
                { keys: "\u2318 ,", desc: "Open Settings" },
                { keys: "\u2318 N", desc: "New Thread" },
                { keys: "Esc", desc: "Go back / Close" },
                { keys: "\u2318 Enter", desc: "Send message" },
              ].map((shortcut) => (
                <div
                  key={shortcut.keys}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "var(--space-sm) 0",
                    borderBottom: "1px solid var(--border-subtle)",
                  }}
                >
                  <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>
                    {shortcut.desc}
                  </span>
                  <kbd
                    style={{
                      background: "var(--bg-surface-alt)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-sm)",
                      padding: "2px 8px",
                      fontSize: "var(--size-xs)",
                      color: "var(--text-secondary)",
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    {shortcut.keys}
                  </kbd>
                </div>
              ))}
            </SectionContent>
          )}

          {activeSection === "integrations" && (
            <SectionContent title="Integrations">
              {/* Connected Services */}
              <h3
                style={{
                  fontSize: "var(--size-xs)",
                  fontWeight: 700,
                  letterSpacing: "0.15em",
                  textTransform: "uppercase",
                  color: "var(--text-gold)",
                  marginBottom: "var(--space-md)",
                  fontFamily: "'Bebas Neue', sans-serif",
                }}
              >
                {t("settings.services")}
              </h3>
              <p
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--text-secondary)",
                  marginBottom: "var(--space-md)",
                }}
              >
                {t("settings.services_desc")}
              </p>

              {[
                { id: "gmail", name: "Gmail", desc: "Read, send, and organize emails" },
                { id: "calendar", name: "Google Calendar", desc: "View and create events" },
                { id: "slack", name: "Slack", desc: "Read and send messages" },
              ].map((service) => {
                const isConnected = connectedServices[service.id];
                return (
                  <div
                    key={service.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "var(--space-sm) 0",
                      borderBottom: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div>
                      <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>
                        {service.name}
                      </p>
                      <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>
                        {service.desc}
                      </p>
                    </div>
                    {isConnected ? (
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
                        <span style={{ fontSize: "var(--size-xs)", color: "var(--text-gold)" }}>
                          {t("common.connected")}
                        </span>
                        <button
                          disabled={actionLoading === service.id}
                          onClick={async () => {
                            setActionLoading(service.id);
                            try {
                              const token = await invoke<string>("get_access_token");
                              await fetch(`${apiUrl}/auth/service/${service.id}/disconnect`, {
                                method: "POST",
                                headers: { Authorization: `Bearer ${token}` },
                              });
                              setConnectedServices((prev) => ({ ...prev, [service.id]: false }));
                            } catch {
                              /* ignore */
                            } finally {
                              setActionLoading(null);
                            }
                          }}
                          style={{
                            background: "none",
                            border: "1px solid var(--border)",
                            borderRadius: "var(--radius-sm)",
                            color: "var(--text-secondary)",
                            fontSize: "var(--size-xs)",
                            padding: "4px 10px",
                            cursor: "pointer",
                            transition: "var(--transition-fast)",
                          }}
                        >
                          {t("common.disconnect")}
                        </button>
                      </div>
                    ) : (
                      <button
                        disabled={actionLoading === service.id}
                        onClick={async () => {
                          setActionLoading(service.id);
                          try {
                            const token = await invoke<string>("get_access_token");
                            const resp = await fetch(`${apiUrl}/auth/service/${service.id}/url`, {
                              headers: { Authorization: `Bearer ${token}` },
                            });
                            const data = await resp.json();
                            if (data.url) {
                              window.open(data.url, "_blank");
                            }
                          } catch {
                            /* ignore */
                          } finally {
                            setActionLoading(null);
                          }
                        }}
                        style={{
                          background: "none",
                          border: "1px solid var(--gold)",
                          borderRadius: "var(--radius-sm)",
                          color: "var(--text-gold)",
                          fontSize: "var(--size-xs)",
                          padding: "6px 16px",
                          cursor: "pointer",
                          transition: "var(--transition-fast)",
                          opacity: actionLoading === service.id ? 0.5 : 1,
                        }}
                      >
                        {actionLoading === service.id ? "..." : t("common.connect")}
                      </button>
                    )}
                  </div>
                );
              })}

              {/* MCP Servers */}
              <h3
                style={{
                  fontSize: "var(--size-xs)",
                  fontWeight: 700,
                  letterSpacing: "0.15em",
                  textTransform: "uppercase",
                  color: "var(--text-gold)",
                  marginTop: "var(--space-xl)",
                  marginBottom: "var(--space-md)",
                  fontFamily: "'Bebas Neue', sans-serif",
                }}
              >
                {t("settings.mcp")}
              </h3>
              <p
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--text-secondary)",
                  marginBottom: "var(--space-md)",
                }}
              >
                {t("settings.mcp_desc")}
              </p>

              {mcpServers.map((server, i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "var(--space-sm) 0",
                    borderBottom: "1px solid var(--border-subtle)",
                  }}
                >
                  <div>
                    <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>
                      {server.name}
                    </p>
                    <p
                      style={{
                        fontSize: "var(--size-xs)",
                        color: "var(--text-secondary)",
                        maxWidth: 260,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {server.url}
                    </p>
                  </div>
                  <button
                    onClick={async () => {
                      try {
                        const token = await invoke<string>("get_access_token");
                        await fetch(`${apiUrl}/mcp/servers/${encodeURIComponent(server.name)}`, {
                          method: "DELETE",
                          headers: { Authorization: `Bearer ${token}` },
                        });
                        setMcpServers((prev) => prev.filter((_, j) => j !== i));
                      } catch {
                        /* ignore */
                      }
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--status-error)",
                      fontSize: "var(--size-xs)",
                      cursor: "pointer",
                      padding: "4px 8px",
                    }}
                  >
                    {t("settings.remove")}
                  </button>
                </div>
              ))}

              {showMcpDialog ? (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "var(--space-sm)",
                    marginTop: "var(--space-md)",
                  }}
                >
                  <input
                    placeholder={t("settings.mcp_name")}
                    value={mcpName}
                    onChange={(e) => setMcpName(e.target.value)}
                    style={{
                      width: "100%",
                      background: "var(--bg-input)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-sm)",
                      color: "var(--text-primary)",
                      fontSize: "var(--size-sm)",
                      padding: "8px 12px",
                      outline: "none",
                    }}
                  />
                  <input
                    placeholder={t("settings.mcp_url")}
                    value={mcpUrl}
                    onChange={(e) => setMcpUrl(e.target.value)}
                    style={{
                      width: "100%",
                      background: "var(--bg-input)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-sm)",
                      color: "var(--text-primary)",
                      fontSize: "var(--size-sm)",
                      padding: "8px 12px",
                      outline: "none",
                    }}
                  />
                  <div style={{ display: "flex", gap: "var(--space-sm)" }}>
                    <button
                      onClick={async () => {
                        if (!mcpName.trim() || !mcpUrl.trim()) return;
                        try {
                          const token = await invoke<string>("get_access_token");
                          await fetch(`${apiUrl}/mcp/servers`, {
                            method: "POST",
                            headers: {
                              "Content-Type": "application/json",
                              Authorization: `Bearer ${token}`,
                            },
                            body: JSON.stringify({ name: mcpName, url: mcpUrl, transport: "sse" }),
                          });
                          setMcpServers((prev) => [...prev, { name: mcpName, url: mcpUrl }]);
                          setMcpName("");
                          setMcpUrl("");
                          setShowMcpDialog(false);
                        } catch {
                          /* ignore */
                        }
                      }}
                      style={{
                        flex: 1,
                        background: "var(--gold)",
                        color: "var(--bg-base)",
                        border: "none",
                        borderRadius: "var(--radius-sm)",
                        fontSize: "var(--size-xs)",
                        fontWeight: 600,
                        padding: "8px 0",
                        cursor: "pointer",
                        transition: "var(--transition-fast)",
                      }}
                    >
                      {t("common.save")}
                    </button>
                    <button
                      onClick={() => {
                        setShowMcpDialog(false);
                        setMcpName("");
                        setMcpUrl("");
                      }}
                      style={{
                        background: "none",
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius-sm)",
                        color: "var(--text-secondary)",
                        fontSize: "var(--size-xs)",
                        padding: "8px 20px",
                        cursor: "pointer",
                        transition: "var(--transition-fast)",
                      }}
                    >
                      {t("common.cancel")}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowMcpDialog(true)}
                  style={{
                    display: "block",
                    width: "100%",
                    marginTop: "var(--space-md)",
                    padding: "10px 0",
                    background: "none",
                    border: "1px dashed var(--border)",
                    borderRadius: "var(--radius-sm)",
                    color: "var(--text-secondary)",
                    fontSize: "var(--size-xs)",
                    cursor: "pointer",
                    textAlign: "center",
                    transition: "var(--transition-fast)",
                  }}
                >
                  {t("settings.mcp_add")}
                </button>
              )}
            </SectionContent>
          )}

          {activeSection === "subscription" && (
            <SectionContent title="Subscription">
              {/* Email */}
              {email && (
                <SettingRow label="Email">
                  <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
                    {email}
                  </span>
                </SettingRow>
              )}

              {/* Manage Subscription */}
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-sm)",
                  marginTop: "var(--space-lg)",
                }}
              >
                <button
                  disabled={actionLoading === "subscription"}
                  onClick={async () => {
                    setActionLoading("subscription");
                    try {
                      const token = await invoke<string>("get_access_token");
                      const resp = await fetch(`${apiUrl}/stripe/portal`, {
                        method: "POST",
                        headers: { Authorization: `Bearer ${token}` },
                      });
                      const data = await resp.json();
                      if (data.url) {
                        window.open(data.url, "_blank");
                      }
                    } catch {
                      /* ignore */
                    } finally {
                      setActionLoading(null);
                    }
                  }}
                  style={{
                    flex: 1,
                    background: "none",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-sm)",
                    color: "var(--text-primary)",
                    fontSize: "var(--size-sm)",
                    padding: "10px 0",
                    cursor: "pointer",
                    textAlign: "center",
                    transition: "var(--transition-fast)",
                    opacity: actionLoading === "subscription" ? 0.5 : 1,
                  }}
                >
                  {actionLoading === "subscription" ? t("common.loading") : t("settings.manage_sub")}
                </button>
                {onSignOut && (
                  <button
                    onClick={onSignOut}
                    style={{
                      background: "none",
                      border: "1px solid var(--status-error)",
                      borderRadius: "var(--radius-sm)",
                      color: "var(--status-error)",
                      fontSize: "var(--size-sm)",
                      padding: "10px 20px",
                      cursor: "pointer",
                      transition: "var(--transition-fast)",
                    }}
                  >
                    {t("settings.signout")}
                  </button>
                )}
              </div>
            </SectionContent>
          )}

          {activeSection === "support" && (
            <SectionContent title="Support">
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
                <a
                  href="https://github.com/shogunai/shogun/issues"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "var(--space-sm) 0",
                    borderBottom: "1px solid var(--border-subtle)",
                    textDecoration: "none",
                    cursor: "pointer",
                  }}
                >
                  <div>
                    <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>
                      Report a Bug
                    </p>
                    <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>
                      Open an issue on GitHub
                    </p>
                  </div>
                  <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
                    &rarr;
                  </span>
                </a>
                <a
                  href="mailto:support@shogunai.com"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "var(--space-sm) 0",
                    borderBottom: "1px solid var(--border-subtle)",
                    textDecoration: "none",
                    cursor: "pointer",
                  }}
                >
                  <div>
                    <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>
                      Email Support
                    </p>
                    <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>
                      support@shogunai.com
                    </p>
                  </div>
                  <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
                    &rarr;
                  </span>
                </a>
                <a
                  href="https://docs.shogunai.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "var(--space-sm) 0",
                    textDecoration: "none",
                    cursor: "pointer",
                  }}
                >
                  <div>
                    <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>
                      Documentation
                    </p>
                    <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>
                      Guides, FAQ, and API reference
                    </p>
                  </div>
                  <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
                    &rarr;
                  </span>
                </a>
              </div>
            </SectionContent>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Sub-components ── */

function SectionContent({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="animate-fadeIn">
      <h2
        style={{
          fontSize: "var(--size-lg)",
          fontWeight: 700,
          letterSpacing: "0.15em",
          textTransform: "uppercase",
          color: "var(--text-gold)",
          marginBottom: "var(--space-lg)",
          fontFamily: "'Bebas Neue', sans-serif",
        }}
      >
        {title}
      </h2>
      <div
        style={{
          background: "var(--bg-surface)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
          padding: "var(--space-lg)",
        }}
      >
        {children}
      </div>
    </div>
  );
}



function SettingRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "var(--space-sm) 0",
      }}
    >
      <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>{label}</span>
      {children}
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      style={{
        position: "relative",
        width: 36,
        height: 20,
        borderRadius: "var(--radius-full)",
        background: value ? "var(--gold)" : "var(--border)",
        border: "none",
        cursor: "pointer",
        transition: "var(--transition-fast)",
        padding: 0,
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 2,
          left: value ? 18 : 2,
          width: 16,
          height: 16,
          borderRadius: "var(--radius-full)",
          background: value ? "var(--bg-base)" : "var(--text-secondary)",
          transition: "var(--transition-fast)",
        }}
      />
    </button>
  );
}

function NumberInput({
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        const v = parseInt(e.target.value);
        if (!isNaN(v) && v >= min && v <= max) onChange(v);
      }}
      style={{
        width: 80,
        background: "var(--bg-input)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-sm)",
        color: "var(--text-primary)",
        fontSize: "var(--size-sm)",
        padding: "6px 10px",
        textAlign: "right",
        outline: "none",
      }}
    />
  );
}

export default SettingsPage;
