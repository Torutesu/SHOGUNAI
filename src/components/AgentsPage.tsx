import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";

interface Agent {
  id: string;
  name: string;
  description: string;
  instructions: string;
  schedule: string | null;
  tools: string[];
  enabled: boolean;
}

interface AgentRun {
  id: string;
  status: string;
  output_summary: string | null;
  created_at: string;
  agents: { name: string };
}

const AVAILABLE_TOOLS = [
  { id: "gmail", name: "Gmail", desc: "Read, send, organize emails" },
  { id: "calendar", name: "Calendar", desc: "View and create events" },
  { id: "slack", name: "Slack", desc: "Read and send messages" },
];

const SCHEDULE_PRESETS = [
  { label: "Every morning (6 AM)", value: "0 6 * * *" },
  { label: "Every evening (9 PM)", value: "0 21 * * *" },
  { label: "Every hour", value: "0 * * * *" },
  { label: "Every 30 min", value: "*/30 * * * *" },
  { label: "Custom", value: "custom" },
];

function AgentsPage({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [editing, setEditing] = useState<Partial<Agent> | null>(null);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [tab, setTab] = useState<"list" | "create" | "activity">("list");
  const [isCustomSchedule, setIsCustomSchedule] = useState(false);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const getApiUrl = (): string => {
    return import.meta.env.VITE_API_URL || "";
  };

  const getToken = useCallback(async (): Promise<string> => {
    try {
      const state = await invoke<{
        is_authenticated: boolean;
        user_id?: string;
        email?: string;
        api_url?: string;
      }>("get_auth_state");

      if (!state.is_authenticated) {
        throw new Error("Not authenticated");
      }

      // Get token from auth manager via a dedicated command
      // For now, use the api_url as indicator and get token from keychain
      const settings = await invoke<{ api_keys: Array<{ provider: string; key: string }> }>("get_settings");
      // The actual auth token comes from the auth state
      // We need to get it from the Tauri auth system
      const result = await invoke<string>("get_access_token").catch(() => "");
      return result;
    } catch {
      return "";
    }
  }, []);

  const loadAgents = useCallback(async () => {
    const apiUrl = getApiUrl();
    if (!apiUrl) return;

    try {
      const token = await getToken();
      const resp = await fetch(`${apiUrl}/agents`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`Failed to load agents: ${resp.status}`);
      const data = await resp.json();
      setAgents(data.agents || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load agents");
    }
  }, [getToken]);

  const loadRuns = useCallback(async () => {
    const apiUrl = getApiUrl();
    if (!apiUrl) return;

    try {
      const token = await getToken();
      const resp = await fetch(`${apiUrl}/agents/runs?limit=20`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`Failed to load runs: ${resp.status}`);
      const data = await resp.json();
      setRuns(data.runs || []);
    } catch (e) {
      console.error("Load runs failed:", e);
    }
  }, [getToken]);

  useEffect(() => {
    loadAgents();
    loadRuns();
  }, [loadAgents, loadRuns]);

  const handleSave = async () => {
    if (!editing?.name?.trim() || !editing?.instructions?.trim()) {
      setError(t("agents.name_required"));
      return;
    }

    setLoadingAction("save");
    setError(null);

    try {
      const apiUrl = getApiUrl();
      if (!apiUrl) throw new Error(t("agents.api_not_configured"));

      const token = await getToken();
      const method = editing.id ? "PUT" : "POST";
      const url = editing.id ? `${apiUrl}/agents/${editing.id}` : `${apiUrl}/agents`;

      const resp = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: editing.name,
          description: editing.description || "",
          instructions: editing.instructions,
          schedule: editing.schedule || null,
          tools: editing.tools || [],
        }),
      });

      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || `Save failed: ${resp.status}`);
      }

      setEditing(null);
      setTab("list");
      setIsCustomSchedule(false);
      loadAgents();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setLoadingAction(null);
    }
  };

  const handleTrigger = async (agentId: string) => {
    setLoadingAction(`trigger-${agentId}`);
    try {
      const apiUrl = getApiUrl();
      const token = await getToken();
      const resp = await fetch(`${apiUrl}/agents/${agentId}/run`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`Trigger failed: ${resp.status}`);
      loadRuns();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Trigger failed");
    } finally {
      setLoadingAction(null);
    }
  };

  const handleDelete = async (agentId: string) => {
    setLoadingAction(`delete-${agentId}`);
    try {
      const apiUrl = getApiUrl();
      const token = await getToken();
      const resp = await fetch(`${apiUrl}/agents/${agentId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`Delete failed: ${resp.status}`);
      loadAgents();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setLoadingAction(null);
    }
  };

  const statusColor = (s: string) => {
    if (s === "completed") return "#4CAF50";
    if (s === "running") return "var(--accent)";
    if (s === "failed") return "#ff4444";
    return "var(--text-secondary)";
  };

  return (
    <div className="flex h-full flex-col" style={{ background: "var(--bg-primary)" }}>
      <header
        className="flex items-center gap-3 border-b px-5 py-3"
        style={{ borderColor: "var(--border)" }}
      >
        <button
          onClick={onBack}
          className="text-xs px-2 py-1 hover:opacity-70"
          style={{ color: "var(--text-secondary)", border: "1px solid var(--border)" }}
        >
          {t("common.back")}
        </button>
        <h1
          className="text-sm font-bold tracking-[0.3em]"
          style={{ color: "var(--accent)", fontFamily: "'Bebas Neue', sans-serif" }}
        >
          {t("agents.title")}
        </h1>
      </header>

      {/* Error banner */}
      {error && (
        <div
          className="flex items-center justify-between px-5 py-2 text-xs"
          style={{ background: "rgba(255,68,68,0.1)", color: "#ff4444" }}
        >
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-2 hover:opacity-70">×</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b" style={{ borderColor: "var(--border)" }}>
        {(["list", "activity"] as const).map((tabKey) => (
          <button
            key={tabKey}
            className="flex-1 py-2 text-xs font-medium tracking-wider"
            style={{
              color: tab === tabKey ? "var(--accent)" : "var(--text-secondary)",
              borderBottom: tab === tabKey ? "2px solid var(--accent)" : "2px solid transparent",
            }}
            onClick={() => setTab(tabKey)}
          >
            {tabKey === "list" ? t("agents.my_agents") : t("agents.activity")}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        {tab === "create" || editing ? (
          <div className="p-5 space-y-4">
            <input
              placeholder={t("agents.name_placeholder")}
              value={editing?.name || ""}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className="w-full bg-transparent px-4 py-3 text-sm outline-none"
              style={{ color: "var(--text-primary)", border: "1px solid var(--border)" }}
            />
            <input
              placeholder={t("agents.desc_placeholder")}
              value={editing?.description || ""}
              onChange={(e) =>
                setEditing({ ...editing, description: e.target.value })
              }
              className="w-full bg-transparent px-4 py-2 text-sm outline-none"
              style={{ color: "var(--text-primary)", border: "1px solid var(--border)" }}
            />
            <textarea
              placeholder={t("agents.instructions_placeholder")}
              value={editing?.instructions || ""}
              onChange={(e) =>
                setEditing({ ...editing, instructions: e.target.value })
              }
              rows={6}
              className="w-full bg-transparent px-4 py-3 text-sm outline-none resize-none"
              style={{ color: "var(--text-primary)", border: "1px solid var(--border)" }}
            />

            {/* Schedule */}
            <div>
              <label className="text-xs mb-2 block" style={{ color: "var(--text-secondary)" }}>
                {t("agents.schedule")}
              </label>
              <div className="flex flex-wrap gap-2">
                {SCHEDULE_PRESETS.map((p) => {
                  const isSelected = p.value === "custom"
                    ? isCustomSchedule
                    : editing?.schedule === p.value;
                  return (
                    <button
                      key={p.value}
                      className="text-xs px-3 py-1.5"
                      style={{
                        color: isSelected ? "var(--bg-primary)" : "var(--text-secondary)",
                        background: isSelected ? "var(--accent)" : "transparent",
                        border: "1px solid var(--border)",
                      }}
                      onClick={() => {
                        if (p.value === "custom") {
                          setIsCustomSchedule(true);
                          setEditing({ ...editing, schedule: editing?.schedule || "" });
                        } else {
                          setIsCustomSchedule(false);
                          setEditing({ ...editing, schedule: p.value });
                        }
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              {isCustomSchedule && (
                <input
                  placeholder={t("agents.cron_placeholder")}
                  value={editing?.schedule || ""}
                  onChange={(e) => setEditing({ ...editing, schedule: e.target.value })}
                  className="w-full bg-transparent px-4 py-2 mt-2 text-sm outline-none"
                  style={{ color: "var(--text-primary)", border: "1px solid var(--border)" }}
                />
              )}
            </div>

            {/* Tools */}
            <div>
              <label className="text-xs mb-2 block" style={{ color: "var(--text-secondary)" }}>
                {t("agents.tools")}
              </label>
              <div className="space-y-2">
                {AVAILABLE_TOOLS.map((tool) => {
                  const selected = editing?.tools?.includes(tool.id);
                  return (
                    <button
                      key={tool.id}
                      className="w-full flex items-center gap-3 p-3 text-left"
                      style={{
                        background: selected ? "var(--bg-secondary)" : "transparent",
                        border: `1px solid ${selected ? "var(--accent)" : "var(--border)"}`,
                      }}
                      onClick={() => {
                        const current = editing?.tools || [];
                        setEditing({
                          ...editing,
                          tools: selected
                            ? current.filter((tid) => tid !== tool.id)
                            : [...current, tool.id],
                        });
                      }}
                    >
                      <span
                        className="h-3 w-3 flex-shrink-0"
                        style={{
                          background: selected ? "var(--accent)" : "transparent",
                          border: `1px solid ${selected ? "var(--accent)" : "var(--border)"}`,
                        }}
                      />
                      <div>
                        <p className="text-sm" style={{ color: "var(--text-primary)" }}>
                          {tool.name}
                        </p>
                        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                          {tool.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleSave}
                disabled={loadingAction === "save"}
                className="flex-1 py-3 text-sm font-medium tracking-wider disabled:opacity-50"
                style={{ background: "var(--accent)", color: "var(--bg-primary)" }}
              >
                {loadingAction === "save" ? t("agents.saving") : editing?.id ? t("agents.update_btn") : t("agents.create_btn")}
              </button>
              <button
                onClick={() => {
                  setEditing(null);
                  setTab("list");
                  setIsCustomSchedule(false);
                  setError(null);
                }}
                className="px-6 py-3 text-sm"
                style={{ color: "var(--text-secondary)", border: "1px solid var(--border)" }}
              >
                {t("common.cancel")}
              </button>
            </div>
          </div>
        ) : tab === "list" ? (
          <div className="p-5 space-y-3">
            <button
              onClick={() => {
                setEditing({ tools: [] });
                setTab("create");
                setError(null);
              }}
              className="w-full py-3 text-sm font-medium tracking-wider hover:opacity-90"
              style={{ background: "var(--accent)", color: "var(--bg-primary)" }}
            >
              {t("agents.create")}
            </button>
            {agents.map((agent) => (
              <div
                key={agent.id}
                className="p-4"
                style={{ background: "var(--bg-secondary)", border: "1px solid var(--border)" }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium" style={{ color: "var(--accent)" }}>
                    {agent.name}
                  </span>
                  <span
                    className="h-2 w-2"
                    style={{
                      background: agent.enabled ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  />
                </div>
                {agent.description && (
                  <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                    {agent.description}
                  </p>
                )}
                {agent.schedule && (
                  <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                    Schedule: {agent.schedule}
                  </p>
                )}
                {agent.tools.length > 0 && (
                  <div className="flex gap-1 mt-2">
                    {agent.tools.map((toolId) => (
                      <span
                        key={toolId}
                        className="text-[10px] px-2 py-0.5"
                        style={{ background: "var(--bg-tertiary)", color: "var(--text-secondary)", border: "1px solid var(--border)" }}
                      >
                        {toolId}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => handleTrigger(agent.id)}
                    disabled={loadingAction === `trigger-${agent.id}`}
                    className="text-xs px-3 py-1 disabled:opacity-50"
                    style={{ background: "var(--accent)", color: "var(--bg-primary)" }}
                  >
                    {loadingAction === `trigger-${agent.id}` ? t("agents.running") : t("agents.run_now")}
                  </button>
                  <button
                    onClick={() => {
                      setEditing(agent);
                      setTab("create");
                      setIsCustomSchedule(
                        !!agent.schedule && !SCHEDULE_PRESETS.some((p) => p.value === agent.schedule)
                      );
                    }}
                    className="text-xs px-3 py-1"
                    style={{ color: "var(--text-secondary)", border: "1px solid var(--border)" }}
                  >
                    {t("common.edit")}
                  </button>
                  <button
                    onClick={() => handleDelete(agent.id)}
                    disabled={loadingAction === `delete-${agent.id}`}
                    className="text-xs px-3 py-1 disabled:opacity-50"
                    style={{ color: "#ff4444", border: "1px solid #ff4444" }}
                  >
                    {loadingAction === `delete-${agent.id}` ? t("agents.deleting") : t("common.delete")}
                  </button>
                </div>
              </div>
            ))}
            {!agents.length && (
              <p className="text-center text-sm py-8" style={{ color: "var(--text-secondary)" }}>
                {t("agents.no_agents")}
              </p>
            )}
          </div>
        ) : (
          <div className="p-5 space-y-2">
            {runs.map((run) => (
              <div
                key={run.id}
                className="p-3"
                style={{ borderBottom: "1px solid var(--border)" }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm" style={{ color: "var(--text-primary)" }}>
                    {run.agents?.name || "Unknown"}
                  </span>
                  <span
                    className="text-xs font-medium tracking-wider"
                    style={{ color: statusColor(run.status) }}
                  >
                    {run.status.toUpperCase()}
                  </span>
                </div>
                <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                  {new Date(run.created_at).toLocaleString()}
                </p>
                {run.output_summary && (
                  <p className="text-xs mt-2" style={{ color: "var(--text-secondary)" }}>
                    {run.output_summary}
                  </p>
                )}
              </div>
            ))}
            {!runs.length && (
              <p className="text-center text-sm py-8" style={{ color: "var(--text-secondary)" }}>
                {t("agents.no_runs")}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default AgentsPage;
