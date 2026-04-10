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
  const { t } = useI18n();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [newApp, setNewApp] = useState("");
  const [saved, setSaved] = useState(false);
  const [connectedServices, setConnectedServices] = useState<Record<string, boolean>>({});
  const [showMcpDialog, setShowMcpDialog] = useState(false);
  const [mcpUrl, setMcpUrl] = useState("");
  const [mcpName, setMcpName] = useState("");
  const [mcpServers, setMcpServers] = useState<Array<{ name: string; url: string }>>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const apiUrl = import.meta.env.VITE_API_URL || "";

  useEffect(() => {
    invoke<Settings>("get_settings").then(setSettings).catch(console.error);

    // Check connected service status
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

        // Load MCP servers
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
    await invoke("add_excluded_app", { app: newApp.trim() });
    setSettings({
      ...settings,
      excluded_apps: [...settings.excluded_apps, newApp.trim()],
    });
    setNewApp("");
  };

  const handleRemoveApp = async (app: string) => {
    if (!settings) return;
    await invoke("remove_excluded_app", { app });
    setSettings({
      ...settings,
      excluded_apps: settings.excluded_apps.filter((a) => a !== app),
    });
  };

  const handleSetApiKey = async (provider: string, key: string) => {
    if (!settings) return;
    if (key.trim()) {
      await invoke("set_api_key", { provider, key: key.trim() });
    } else {
      await invoke("remove_api_key", { provider });
    }
    invoke<Settings>("get_settings").then(setSettings);
  };

  if (!settings) return null;

  return (
    <div className="flex h-full flex-col" style={{ background: "var(--bg-primary)" }}>
      <header
        className="flex items-center gap-3 border-b px-5 py-3"
        style={{ borderColor: "var(--border)" }}
        data-tauri-drag-region
      >
        <button
          onClick={onBack}
          className="text-xs px-2 py-1 transition-opacity hover:opacity-70"
          style={{ color: "var(--text-secondary)", border: "1px solid var(--border)" }}
        >
          {t("common.back")}
        </button>
        <h1
          className="text-sm font-bold tracking-[0.3em] uppercase"
          style={{ color: "var(--accent)", fontFamily: "'Bebas Neue', sans-serif" }}
        >
          {t("settings.title")}
        </h1>
        {saved && (
          <span className="ml-auto text-xs" style={{ color: "var(--accent)" }}>
            {t("common.saved")}
          </span>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
        {/* Capture Settings */}
        <Section title={t("settings.capture")}>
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
        </Section>

        {/* Excluded Apps */}
        <Section title={t("settings.excluded")}>
          <p className="text-xs mb-3" style={{ color: "var(--text-secondary)" }}>
            {t("settings.excluded_desc")}
          </p>
          <div className="space-y-1.5">
            {settings.excluded_apps.map((app) => (
              <div
                key={app}
                className="flex items-center justify-between px-3 py-2"
                style={{ background: "var(--bg-secondary)", border: "1px solid var(--border)" }}
              >
                <span className="text-sm">{app}</span>
                <button
                  onClick={() => handleRemoveApp(app)}
                  className="text-xs px-1.5 py-0.5 hover:opacity-70"
                  style={{ color: "var(--text-secondary)" }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2 mt-2">
            <input
              type="text"
              value={newApp}
              onChange={(e) => setNewApp(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddApp()}
              placeholder={t("settings.app_placeholder")}
              className="flex-1 bg-transparent px-3 py-2 text-sm outline-none"
              style={{
                color: "var(--text-primary)",
                border: "1px solid var(--border)",
              }}
            />
            <button
              onClick={handleAddApp}
              className="px-3 py-2 text-xs font-medium transition-opacity hover:opacity-80"
              style={{
                background: "var(--accent)",
                color: "var(--bg-primary)",
              }}
            >
              {t("settings.add")}
            </button>
          </div>
        </Section>

        {/* API Keys (BYOK) */}
        <Section title={t("settings.api_keys")}>
          <p className="text-xs mb-3" style={{ color: "var(--text-secondary)" }}>
            {t("settings.api_keys_desc")}
          </p>
          <div className="space-y-3">
            {PROVIDERS.map((provider) => {
              const existing = settings.api_keys.find((k) => k.provider === provider.id);
              return (
                <div key={provider.id}>
                  <label
                    className="text-xs font-medium mb-1 block"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {provider.name}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      defaultValue={existing?.key || ""}
                      placeholder={provider.placeholder}
                      onBlur={(e) => handleSetApiKey(provider.id, e.target.value)}
                      className="flex-1 bg-transparent px-3 py-2 text-sm outline-none"
                      style={{
                        color: "var(--text-primary)",
                        border: "1px solid var(--border)",
                      }}
                    />
                    {existing && (
                      <span
                        className="flex items-center px-2 text-xs"
                        style={{ color: "var(--accent)" }}
                      >
                        ✓
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Section>

        {/* Data Management */}
        <Section title={t("settings.data")}>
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
        </Section>

        {/* Connected Services (for Agent tools) */}
        <Section title={t("settings.services")}>
          <p className="text-xs mb-3" style={{ color: "var(--text-secondary)" }}>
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
                className="flex items-center justify-between py-2"
              >
                <div>
                  <p className="text-sm" style={{ color: "var(--text-primary)" }}>{service.name}</p>
                  <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{service.desc}</p>
                </div>
                {isConnected ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs" style={{ color: "var(--accent)" }}>{t("common.connected")}</span>
                    <button
                      className="text-xs px-2 py-1 transition-opacity hover:opacity-80"
                      style={{ border: "1px solid var(--border)", color: "var(--text-secondary)" }}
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
                        } catch { /* ignore */ } finally {
                          setActionLoading(null);
                        }
                      }}
                    >
                      {t("common.disconnect")}
                    </button>
                  </div>
                ) : (
                  <button
                    className="text-xs px-3 py-1.5 transition-opacity hover:opacity-80"
                    style={{ border: "1px solid var(--accent)", color: "var(--accent)" }}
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
                      } catch { /* ignore */ } finally {
                        setActionLoading(null);
                      }
                    }}
                  >
                    {actionLoading === service.id ? "..." : t("common.connect")}
                  </button>
                )}
              </div>
            );
          })}
        </Section>

        {/* MCP Servers */}
        <Section title={t("settings.mcp")}>
          <p className="text-xs mb-3" style={{ color: "var(--text-secondary)" }}>
            {t("settings.mcp_desc")}
          </p>
          {mcpServers.map((server, i) => (
            <div
              key={i}
              className="flex items-center justify-between py-2 mb-1"
              style={{ borderBottom: "1px solid var(--border)" }}
            >
              <div>
                <p className="text-sm" style={{ color: "var(--text-primary)" }}>{server.name}</p>
                <p className="text-xs truncate max-w-[200px]" style={{ color: "var(--text-secondary)" }}>{server.url}</p>
              </div>
              <button
                className="text-xs px-2 py-1 hover:opacity-70"
                style={{ color: "#ff4444" }}
                onClick={async () => {
                  try {
                    const token = await invoke<string>("get_access_token");
                    await fetch(`${apiUrl}/mcp/servers/${encodeURIComponent(server.name)}`, {
                      method: "DELETE",
                      headers: { Authorization: `Bearer ${token}` },
                    });
                    setMcpServers((prev) => prev.filter((_, j) => j !== i));
                  } catch { /* ignore */ }
                }}
              >
                {t("settings.remove")}
              </button>
            </div>
          ))}
          {showMcpDialog ? (
            <div className="space-y-2 mt-2">
              <input
                placeholder={t("settings.mcp_name")}
                value={mcpName}
                onChange={(e) => setMcpName(e.target.value)}
                className="w-full bg-transparent px-3 py-2 text-sm outline-none"
                style={{ color: "var(--text-primary)", border: "1px solid var(--border)" }}
              />
              <input
                placeholder={t("settings.mcp_url")}
                value={mcpUrl}
                onChange={(e) => setMcpUrl(e.target.value)}
                className="w-full bg-transparent px-3 py-2 text-sm outline-none"
                style={{ color: "var(--text-primary)", border: "1px solid var(--border)" }}
              />
              <div className="flex gap-2">
                <button
                  className="flex-1 py-2 text-xs font-medium transition-opacity hover:opacity-80"
                  style={{ background: "var(--accent)", color: "var(--bg-primary)" }}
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
                    } catch { /* ignore */ }
                  }}
                >
                  {t("common.save")}
                </button>
                <button
                  className="px-4 py-2 text-xs"
                  style={{ color: "var(--text-secondary)", border: "1px solid var(--border)" }}
                  onClick={() => { setShowMcpDialog(false); setMcpName(""); setMcpUrl(""); }}
                >
                  {t("common.cancel")}
                </button>
              </div>
            </div>
          ) : (
            <button
              className="w-full py-2 text-xs text-center transition-opacity hover:opacity-80"
              style={{ border: "1px dashed var(--border)", color: "var(--text-secondary)" }}
              onClick={() => setShowMcpDialog(true)}
            >
              {t("settings.mcp_add")}
            </button>
          )}
        </Section>

        {/* Account */}
        <Section title={t("settings.account")}>
          {email && (
            <SettingRow label="Email">
              <span className="text-sm" style={{ color: "var(--text-secondary)" }}>
                {email}
              </span>
            </SettingRow>
          )}
          <div className="flex gap-2 mt-3">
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
                } catch { /* ignore */ } finally {
                  setActionLoading(null);
                }
              }}
              className="flex-1 py-2 text-xs text-center transition-opacity hover:opacity-80 disabled:opacity-50"
              style={{ border: "1px solid var(--border)", color: "var(--text-secondary)" }}
            >
              {actionLoading === "subscription" ? t("common.loading") : t("settings.manage_sub")}
            </button>
            {onSignOut && (
              <button
                onClick={onSignOut}
                className="px-4 py-2 text-xs transition-opacity hover:opacity-80"
                style={{ border: "1px solid #ff4444", color: "#ff4444" }}
              >
                {t("settings.signout")}
              </button>
            )}
          </div>
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2
        className="text-xs font-bold tracking-[0.2em] mb-3"
        style={{ color: "var(--accent)", fontFamily: "'Bebas Neue', sans-serif" }}
      >
        {title}
      </h2>
      <div
        className="p-4"
        style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)" }}
      >
        {children}
      </div>
    </div>
  );
}

function SettingRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-sm" style={{ color: "var(--text-primary)" }}>
        {label}
      </span>
      {children}
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className="relative h-5 w-9 transition-colors"
      style={{
        background: value ? "var(--accent)" : "var(--border)",
      }}
    >
      <span
        className="absolute top-0.5 h-4 w-4 transition-transform"
        style={{
          background: value ? "var(--bg-primary)" : "var(--text-secondary)",
          left: value ? "18px" : "2px",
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
      className="w-20 bg-transparent px-2 py-1 text-right text-sm outline-none"
      style={{
        color: "var(--text-primary)",
        border: "1px solid var(--border)",
      }}
    />
  );
}

export default SettingsPage;
