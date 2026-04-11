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

interface PresetAgent {
  id: string;
  nameKey: string;
  descKey: string;
  triggerKey: string;
  icon: string;
  pro?: boolean;
}

const PRESET_AGENTS: PresetAgent[] = [
  { id: "meeting-closer", nameKey: "agents.meeting_closer", descKey: "agents.meeting_closer_desc", triggerKey: "agents.trigger_meeting", icon: "M" },
  { id: "email-drafter", nameKey: "agents.email_drafter", descKey: "agents.email_drafter_desc", triggerKey: "agents.trigger_email", icon: "E" },
  { id: "daily-briefer", nameKey: "agents.daily_briefer", descKey: "agents.daily_briefer_desc", triggerKey: "agents.trigger_morning", icon: "D" },
  { id: "task-extractor", nameKey: "agents.task_extractor", descKey: "agents.task_extractor_desc", triggerKey: "agents.trigger_realtime", icon: "T" },
  { id: "pipe-builder", nameKey: "agents.pipe_builder", descKey: "agents.pipe_builder_desc", triggerKey: "agents.trigger_manual", icon: "P", pro: true },
];

function AgentsPage({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [editing, setEditing] = useState<Partial<Agent> | null>(null);
  const [_runs, setRuns] = useState<AgentRun[]>([]);
  const [isCustomSchedule, setIsCustomSchedule] = useState(false);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enabledPresets, setEnabledPresets] = useState<Set<string>>(new Set());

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

  // Sync preset enabled state with API agents
  useEffect(() => {
    const activePresetIds = new Set<string>();
    for (const agent of agents) {
      for (const [presetId, config] of Object.entries(PRESET_CONFIGS)) {
        if (agent.name === config.name) {
          activePresetIds.add(presetId);
        }
      }
    }
    setEnabledPresets(activePresetIds);
  }, [agents]);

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

  // Map preset IDs to their default configurations
  const PRESET_CONFIGS: Record<string, { name: string; description: string; instructions: string; schedule: string; tools: string[] }> = {
    "meeting-closer": {
      name: "Meeting Closer",
      description: "Summarizes meetings and extracts action items",
      instructions: "After a meeting ends, generate a concise summary with key decisions, action items with owners, and draft a follow-up email. Use the meeting transcript and any related screen context.",
      schedule: "",
      tools: ["gmail", "calendar"],
    },
    "email-drafter": {
      name: "Email Drafter",
      description: "Drafts replies to important emails",
      instructions: "Monitor for emails that need replies. Draft professional, context-aware responses based on the user's writing style and screen activity. Present drafts for approval before sending.",
      schedule: "0 */2 * * *",
      tools: ["gmail"],
    },
    "daily-briefer": {
      name: "Daily Briefer",
      description: "Generates morning briefings from your activity",
      instructions: "Every morning, compile a briefing from yesterday's screen activity, today's calendar events, and unread priority emails. Highlight action items and deadlines.",
      schedule: "0 7 * * *",
      tools: ["gmail", "calendar"],
    },
    "task-extractor": {
      name: "Task Extractor",
      description: "Extracts tasks from conversations and meetings",
      instructions: "Continuously monitor screen activity for actionable tasks mentioned in conversations, meetings, and documents. Extract tasks with context, deadline hints, and suggested priority.",
      schedule: "*/30 * * * *",
      tools: [],
    },
  };

  const togglePreset = async (presetId: string) => {
    if (presetId === "pipe-builder") return; // Pro-only, skip

    const isCurrentlyOn = enabledPresets.has(presetId);

    // Optimistic UI update
    setEnabledPresets((prev) => {
      const next = new Set(prev);
      if (next.has(presetId)) next.delete(presetId);
      else next.add(presetId);
      return next;
    });

    try {
      const apiUrl = getApiUrl();
      if (!apiUrl) return;
      const token = await getToken();

      if (isCurrentlyOn) {
        // Find the agent by matching name and delete it
        const presetAgent = agents.find(
          (a) => a.name === PRESET_CONFIGS[presetId]?.name
        );
        if (presetAgent) {
          const resp = await fetch(`${apiUrl}/agents/${presetAgent.id}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!resp.ok) throw new Error(`Delete failed: ${resp.status}`);
        }
      } else {
        // Create the preset agent
        const config = PRESET_CONFIGS[presetId];
        if (config) {
          const resp = await fetch(`${apiUrl}/agents`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              name: config.name,
              description: config.description,
              instructions: config.instructions,
              schedule: config.schedule || null,
              tools: config.tools,
            }),
          });
          if (!resp.ok) throw new Error(`Create failed: ${resp.status}`);
        }
      }
      await loadAgents();
    } catch (e) {
      // Revert optimistic update on failure
      setEnabledPresets((prev) => {
        const next = new Set(prev);
        if (isCurrentlyOn) next.add(presetId);
        else next.delete(presetId);
        return next;
      });
      setError(e instanceof Error ? e.message : "Toggle failed");
    }
  };

  // Running agents (from API)
  const runningAgents = agents.filter((a) => a.enabled);

  // ── Edit / Create form ──
  if (editing) {
    return (
      <div className="flex h-full flex-col" style={{ background: "var(--bg-base)" }}>
        {/* Header */}
        <header
          className="flex items-center justify-between px-6 py-5 border-b"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setEditing(null);
                setIsCustomSchedule(false);
                setError(null);
              }}
              className="transition-opacity hover:opacity-70"
              style={{ color: "var(--text-secondary)", fontSize: "var(--size-sm)" }}
            >
              {t("common.back")}
            </button>
            <h1 style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)" }}>
              {editing.id ? t("agents.update_btn") : t("agents.create_btn")}
            </h1>
          </div>
        </header>

        {error && (
          <div
            className="flex items-center justify-between px-6 py-2"
            style={{ background: "rgba(184,68,85,0.1)", color: "var(--status-error)", fontSize: "var(--size-xs)" }}
          >
            <span>{error}</span>
            <button onClick={() => setError(null)} className="ml-2 hover:opacity-70">x</button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Name */}
          <input
            placeholder={t("agents.name_placeholder")}
            value={editing.name || ""}
            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            className="w-full px-4 py-3 outline-none transition-all"
            style={{
              fontSize: "var(--size-sm)",
              color: "var(--text-primary)",
              background: "var(--bg-input)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
            }}
          />

          {/* Description */}
          <input
            placeholder={t("agents.desc_placeholder")}
            value={editing.description || ""}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            className="w-full px-4 py-3 outline-none transition-all"
            style={{
              fontSize: "var(--size-sm)",
              color: "var(--text-primary)",
              background: "var(--bg-input)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
            }}
          />

          {/* Instructions */}
          <textarea
            placeholder={t("agents.instructions_placeholder")}
            value={editing.instructions || ""}
            onChange={(e) => setEditing({ ...editing, instructions: e.target.value })}
            rows={6}
            className="w-full px-4 py-3 outline-none resize-none transition-all"
            style={{
              fontSize: "var(--size-sm)",
              color: "var(--text-primary)",
              background: "var(--bg-input)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
            }}
          />

          {/* Schedule */}
          <div>
            <label
              className="mb-2 block"
              style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}
            >
              {t("agents.schedule")}
            </label>
            <div className="flex flex-wrap gap-2">
              {SCHEDULE_PRESETS.map((p) => {
                const isSelected = p.value === "custom"
                  ? isCustomSchedule
                  : editing.schedule === p.value;
                return (
                  <button
                    key={p.value}
                    className="px-3 py-1.5 transition-all"
                    style={{
                      fontSize: "var(--size-xs)",
                      color: isSelected ? "var(--bg-base)" : "var(--text-secondary)",
                      background: isSelected ? "var(--gold)" : "transparent",
                      border: `1px solid ${isSelected ? "var(--gold)" : "var(--border)"}`,
                      borderRadius: "var(--radius-md)",
                    }}
                    onClick={() => {
                      if (p.value === "custom") {
                        setIsCustomSchedule(true);
                        setEditing({ ...editing, schedule: editing.schedule || "" });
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
                value={editing.schedule || ""}
                onChange={(e) => setEditing({ ...editing, schedule: e.target.value })}
                className="w-full px-4 py-2 mt-3 outline-none"
                style={{
                  fontSize: "var(--size-sm)",
                  color: "var(--text-primary)",
                  background: "var(--bg-input)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                }}
              />
            )}
          </div>

          {/* Tools */}
          <div>
            <label
              className="mb-2 block"
              style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}
            >
              {t("agents.tools")}
            </label>
            <div className="space-y-2">
              {AVAILABLE_TOOLS.map((tool) => {
                const selected = editing.tools?.includes(tool.id);
                return (
                  <button
                    key={tool.id}
                    className="w-full flex items-center gap-3 p-3 text-left transition-all"
                    style={{
                      background: selected ? "var(--bg-surface-alt)" : "var(--bg-surface)",
                      border: `1px solid ${selected ? "var(--gold-dim)" : "var(--border)"}`,
                      borderRadius: "var(--radius-md)",
                    }}
                    onClick={() => {
                      const current = editing.tools || [];
                      setEditing({
                        ...editing,
                        tools: selected
                          ? current.filter((tid) => tid !== tool.id)
                          : [...current, tool.id],
                      });
                    }}
                  >
                    <span
                      className="flex-shrink-0"
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: "var(--radius-sm)",
                        background: selected ? "var(--gold)" : "transparent",
                        border: `1px solid ${selected ? "var(--gold)" : "var(--border)"}`,
                      }}
                    />
                    <div>
                      <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>
                        {tool.name}
                      </p>
                      <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>
                        {tool.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              onClick={handleSave}
              disabled={loadingAction === "save"}
              className="flex-1 py-3 font-medium tracking-wider disabled:opacity-50 transition-opacity hover:opacity-90"
              style={{
                fontSize: "var(--size-sm)",
                background: "var(--gold)",
                color: "var(--bg-base)",
                borderRadius: "var(--radius-md)",
                border: "none",
              }}
            >
              {loadingAction === "save"
                ? t("agents.saving")
                : editing.id
                  ? t("agents.update_btn")
                  : t("agents.create_btn")}
            </button>
            <button
              onClick={() => {
                setEditing(null);
                setIsCustomSchedule(false);
                setError(null);
              }}
              className="px-6 py-3 transition-opacity hover:opacity-70"
              style={{
                fontSize: "var(--size-sm)",
                color: "var(--text-secondary)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
                background: "transparent",
              }}
            >
              {t("common.cancel")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Main list view ──
  return (
    <div className="flex h-full flex-col" style={{ background: "var(--bg-base)" }}>
      {/* Header */}
      <header
        className="flex items-center justify-between px-6 py-5 border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="transition-opacity hover:opacity-70"
            style={{ color: "var(--text-secondary)", fontSize: "var(--size-sm)" }}
          >
            {t("common.back")}
          </button>
          <h1 style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)" }}>
            {t("agents.title")}
          </h1>
        </div>
        <button
          onClick={() => {
            setEditing({ tools: [] });
            setError(null);
          }}
          className="px-4 py-2 transition-opacity hover:opacity-80"
          style={{
            fontSize: "var(--size-sm)",
            color: "var(--text-primary)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)",
            background: "transparent",
          }}
        >
          {t("agents.new_agent")}
        </button>
      </header>

      {/* Error banner */}
      {error && (
        <div
          className="flex items-center justify-between px-6 py-2"
          style={{
            background: "rgba(184,68,85,0.1)",
            color: "var(--status-error)",
            fontSize: "var(--size-xs)",
          }}
        >
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-2 hover:opacity-70">x</button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-6 py-5">
        {/* ── RUNNING section ── */}
        {runningAgents.length > 0 && (
          <div className="mb-6">
            <p
              className="mb-3"
              style={{
                fontSize: "var(--size-xs)",
                color: "var(--text-disabled)",
                letterSpacing: "0.08em",
                fontWeight: 500,
              }}
            >
              {t("agents.running_label")}
            </p>
            <div className="space-y-3">
              {runningAgents.map((agent) => (
                <div
                  key={agent.id}
                  className="flex items-center justify-between animate-fadeIn"
                  style={{
                    background: "var(--bg-surface)",
                    border: "1px solid var(--gold-dim)",
                    borderRadius: "var(--radius-lg)",
                    padding: "var(--space-md)",
                  }}
                >
                  <div className="flex items-center gap-3">
                    {/* Gold pulsing dot */}
                    <span
                      className="animate-pulse flex-shrink-0"
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "var(--radius-full)",
                        background: "var(--gold)",
                        boxShadow: "0 0 8px var(--gold-glow)",
                      }}
                    />
                    <div>
                      <p style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-primary)" }}>
                        {agent.name}
                      </p>
                      <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>
                        {agent.schedule || t("agents.running")}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleTrigger(agent.id)}
                      disabled={loadingAction === `trigger-${agent.id}`}
                      className="px-3 py-1.5 transition-opacity hover:opacity-70 disabled:opacity-50"
                      style={{
                        fontSize: "var(--size-xs)",
                        color: "var(--text-secondary)",
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius-md)",
                        background: "transparent",
                      }}
                    >
                      {loadingAction === `trigger-${agent.id}` ? t("agents.running") : t("agents.run_now")}
                    </button>
                    <button
                      onClick={() => {
                        setEditing(agent);
                        setIsCustomSchedule(
                          !!agent.schedule && !SCHEDULE_PRESETS.some((p) => p.value === agent.schedule)
                        );
                      }}
                      className="px-3 py-1.5 transition-opacity hover:opacity-70"
                      style={{
                        fontSize: "var(--size-xs)",
                        color: "var(--text-secondary)",
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius-md)",
                        background: "transparent",
                      }}
                    >
                      {t("common.edit")}
                    </button>
                    <button
                      onClick={() => handleDelete(agent.id)}
                      disabled={loadingAction === `delete-${agent.id}`}
                      className="px-3 py-1.5 transition-opacity hover:opacity-70 disabled:opacity-50"
                      style={{
                        fontSize: "var(--size-xs)",
                        color: "var(--status-error)",
                        border: "1px solid var(--status-error)",
                        borderRadius: "var(--radius-md)",
                        background: "transparent",
                      }}
                    >
                      {loadingAction === `delete-${agent.id}` ? t("agents.deleting") : t("agents.stop")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Non-running custom agents ── */}
        {agents.filter((a) => !a.enabled).length > 0 && (
          <div className="mb-6">
            <p
              className="mb-3"
              style={{
                fontSize: "var(--size-xs)",
                color: "var(--text-disabled)",
                letterSpacing: "0.08em",
                fontWeight: 500,
              }}
            >
              {t("agents.my_agents")}
            </p>
            <div className="space-y-3">
              {agents
                .filter((a) => !a.enabled)
                .map((agent) => (
                  <div
                    key={agent.id}
                    className="flex items-center justify-between animate-fadeIn"
                    style={{
                      background: "var(--bg-surface)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-lg)",
                      padding: "var(--space-md)",
                    }}
                  >
                    <div>
                      <p style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-primary)" }}>
                        {agent.name}
                      </p>
                      {agent.description && (
                        <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginTop: 2 }}>
                          {agent.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleTrigger(agent.id)}
                        disabled={loadingAction === `trigger-${agent.id}`}
                        className="px-3 py-1.5 transition-opacity hover:opacity-70 disabled:opacity-50"
                        style={{
                          fontSize: "var(--size-xs)",
                          color: "var(--bg-base)",
                          background: "var(--gold)",
                          borderRadius: "var(--radius-md)",
                          border: "none",
                        }}
                      >
                        {loadingAction === `trigger-${agent.id}` ? t("agents.running") : t("agents.run_now")}
                      </button>
                      <button
                        onClick={() => {
                          setEditing(agent);
                          setIsCustomSchedule(
                            !!agent.schedule && !SCHEDULE_PRESETS.some((p) => p.value === agent.schedule)
                          );
                        }}
                        className="px-3 py-1.5 transition-opacity hover:opacity-70"
                        style={{
                          fontSize: "var(--size-xs)",
                          color: "var(--text-secondary)",
                          border: "1px solid var(--border)",
                          borderRadius: "var(--radius-md)",
                          background: "transparent",
                        }}
                      >
                        {t("common.edit")}
                      </button>
                      <button
                        onClick={() => handleDelete(agent.id)}
                        disabled={loadingAction === `delete-${agent.id}`}
                        className="px-3 py-1.5 transition-opacity hover:opacity-70 disabled:opacity-50"
                        style={{
                          fontSize: "var(--size-xs)",
                          color: "var(--status-error)",
                          border: "1px solid var(--status-error)",
                          borderRadius: "var(--radius-md)",
                          background: "transparent",
                        }}
                      >
                        {loadingAction === `delete-${agent.id}` ? t("agents.deleting") : t("common.delete")}
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* ── Agent Library (2-column grid) ── */}
        <div>
          <p
            className="mb-3"
            style={{
              fontSize: "var(--size-xs)",
              color: "var(--text-disabled)",
              letterSpacing: "0.08em",
              fontWeight: 500,
            }}
          >
            {t("agents.library")}
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 12,
            }}
          >
            {PRESET_AGENTS.map((preset) => {
              const isOn = enabledPresets.has(preset.id);
              return (
                <div
                  key={preset.id}
                  className="flex flex-col justify-between animate-fadeIn"
                  style={{
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-lg)",
                    padding: 20,
                  }}
                >
                  <div>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        {/* Icon */}
                        <span
                          className="flex items-center justify-center flex-shrink-0"
                          style={{
                            width: 24,
                            height: 24,
                            fontSize: "var(--size-xs)",
                            fontWeight: 600,
                            color: "var(--gold)",
                            background: "var(--gold-glow)",
                            borderRadius: "var(--radius-sm)",
                          }}
                        >
                          {preset.icon}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <p style={{ fontSize: "var(--size-md)", fontWeight: 600, color: "var(--text-primary)" }}>
                              {t(preset.nameKey as any)}
                            </p>
                            {preset.pro && (
                              <span
                                style={{
                                  fontSize: 9,
                                  fontWeight: 600,
                                  letterSpacing: "0.06em",
                                  color: "var(--gold)",
                                  background: "var(--gold-glow)",
                                  padding: "1px 6px",
                                  borderRadius: "var(--radius-sm)",
                                }}
                              >
                                {t("agents.pro")}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                    <p
                      className="mb-2"
                      style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", lineHeight: 1.5 }}
                    >
                      {t(preset.descKey as any)}
                    </p>
                    <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)" }}>
                      {t(preset.triggerKey as any)}
                    </p>
                  </div>

                  {/* Toggle switch */}
                  <div className="flex justify-end mt-4">
                    <button
                      onClick={() => togglePreset(preset.id)}
                      className="relative transition-all"
                      style={{
                        width: 40,
                        height: 22,
                        borderRadius: "var(--radius-full)",
                        background: isOn ? "var(--gold)" : "var(--bg-surface-alt)",
                        border: `1px solid ${isOn ? "var(--gold)" : "var(--border)"}`,
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      <span
                        className="block transition-all"
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: "var(--radius-full)",
                          background: isOn ? "var(--bg-base)" : "var(--text-disabled)",
                          transform: isOn ? "translateX(19px)" : "translateX(2px)",
                          marginTop: 2,
                        }}
                      />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Empty state */}
        {!agents.length && !PRESET_AGENTS.length && (
          <p
            className="text-center py-12"
            style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}
          >
            {t("agents.no_agents")}
          </p>
        )}
      </div>
    </div>
  );
}

export default AgentsPage;
