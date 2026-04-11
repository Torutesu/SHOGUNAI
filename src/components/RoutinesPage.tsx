import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";

interface Routine {
  id: string;
  name: string;
  description: string;
  schedule: string;
  is_preset: boolean;
  enabled: boolean;
  last_run_at: string | null;
}

interface RoutinePreset {
  titleKey: string;
  descKey: string;
  schedule: string;
  cron: string;
  popular?: boolean;
}

const PRESETS: RoutinePreset[] = [
  {
    titleKey: "routines.morning",
    descKey: "routines.morning_desc",
    schedule: "Every day at 7:00 AM",
    cron: "0 7 * * *",
    popular: true,
  },
  {
    titleKey: "routines.eod",
    descKey: "routines.eod_desc",
    schedule: "Weekdays at 6:00 PM",
    cron: "0 18 * * 1-5",
  },
  {
    titleKey: "routines.weekly",
    descKey: "routines.weekly_desc",
    schedule: "Every Monday at 9:00 AM",
    cron: "0 9 * * 1",
  },
  {
    titleKey: "routines.agent_digest",
    descKey: "routines.agent_digest_desc",
    schedule: "Every day at 8:00 PM",
    cron: "0 20 * * *",
  },
  {
    titleKey: "routines.comm_review",
    descKey: "routines.comm_review_desc",
    schedule: "Weekdays at 5:00 PM",
    cron: "0 17 * * 1-5",
  },
  {
    titleKey: "routines.monthly",
    descKey: "routines.monthly_desc",
    schedule: "1st of each month at 9:00 AM",
    cron: "0 9 1 * *",
  },
];

interface RoutineFormData {
  name: string;
  description: string;
  schedule: string;
}

export default function RoutinesPage() {
  const { t } = useI18n();
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [editingRoutine, setEditingRoutine] = useState<RoutineFormData | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingAction, setSavingAction] = useState<string | null>(null);

  const getApiUrl = (): string => import.meta.env.VITE_API_URL || "";

  const getToken = useCallback(async (): Promise<string> => {
    try {
      const state = await invoke<{ is_authenticated: boolean }>("get_auth_state");
      if (!state.is_authenticated) return "";
      return await invoke<string>("get_access_token").catch(() => "");
    } catch {
      return "";
    }
  }, []);

  const loadRoutines = useCallback(async () => {
    const apiUrl = getApiUrl();
    if (!apiUrl) return;
    setLoading(true);
    try {
      const token = await getToken();
      const resp = await fetch(`${apiUrl}/routines`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`Load failed: ${resp.status}`);
      const data = await resp.json();
      setRoutines(data.routines ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load routines");
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    loadRoutines();
  }, [loadRoutines]);

  // Derive enabled state from API routines
  const enabledRoutines: Record<string, boolean> = {};
  const routineIdByPreset: Record<string, string> = {};
  for (const routine of routines) {
    for (const preset of PRESETS) {
      if (routine.name === t(preset.titleKey as any)) {
        enabledRoutines[preset.titleKey] = routine.enabled;
        routineIdByPreset[preset.titleKey] = routine.id;
      }
    }
  }

  const handleToggle = async (preset: RoutinePreset) => {
    const apiUrl = getApiUrl();
    if (!apiUrl) return;

    const key = preset.titleKey;
    const existingId = routineIdByPreset[key];
    const isCurrentlyEnabled = enabledRoutines[key] ?? false;

    setSavingAction(key);
    setError(null);

    try {
      const token = await getToken();

      if (existingId) {
        // Update existing routine's enabled status
        const resp = await fetch(`${apiUrl}/routines/${existingId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ enabled: !isCurrentlyEnabled }),
        });
        if (!resp.ok) throw new Error(`Toggle failed: ${resp.status}`);
      } else {
        // Create the routine from preset
        const resp = await fetch(`${apiUrl}/routines`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            name: t(preset.titleKey as any),
            description: t(preset.descKey as any),
            schedule: preset.cron,
            is_preset: true,
            enabled: true,
          }),
        });
        if (!resp.ok) throw new Error(`Create failed: ${resp.status}`);
      }
      await loadRoutines();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Toggle failed");
    } finally {
      setSavingAction(null);
    }
  };

  const handlePresetClick = (preset: RoutinePreset) => {
    setSelectedPreset(selectedPreset === preset.titleKey ? null : preset.titleKey);
  };

  const handleCreateCustom = () => {
    setEditingRoutine({ name: "", description: "", schedule: "" });
    setEditingId(null);
    setSelectedPreset(null);
  };

  const handleSaveRoutine = async () => {
    if (!editingRoutine?.name?.trim()) {
      setError("Routine name is required");
      return;
    }

    const apiUrl = getApiUrl();
    if (!apiUrl) return;

    setSavingAction("save");
    setError(null);

    try {
      const token = await getToken();
      const method = editingId ? "PUT" : "POST";
      const url = editingId ? `${apiUrl}/routines/${editingId}` : `${apiUrl}/routines`;

      const resp = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: editingRoutine.name,
          description: editingRoutine.description,
          schedule: editingRoutine.schedule || null,
          is_preset: false,
          enabled: true,
        }),
      });
      if (!resp.ok) throw new Error(`Save failed: ${resp.status}`);

      setEditingRoutine(null);
      setEditingId(null);
      await loadRoutines();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSavingAction(null);
    }
  };

  const handleDeleteRoutine = async (id: string) => {
    const apiUrl = getApiUrl();
    if (!apiUrl) return;

    setSavingAction(`delete-${id}`);
    try {
      const token = await getToken();
      const resp = await fetch(`${apiUrl}/routines/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`Delete failed: ${resp.status}`);
      await loadRoutines();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setSavingAction(null);
    }
  };

  // Custom (non-preset) routines
  const customRoutines = routines.filter((r) => !r.is_preset);

  return (
    <div
      style={{
        padding: "var(--space-lg)",
        height: "100%",
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-lg)",
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <h1 style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)" }}>
          {t("routines.title")}
        </h1>
        <button
          onClick={handleCreateCustom}
          className="btn-ghost btn-press"
          style={{
            borderRadius: "var(--radius-md)",
            padding: "8px 16px",
            fontSize: "var(--size-sm)",
            fontFamily: "var(--font-sans)",
          }}
        >
          {t("routines.new")}
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div
          className="animate-slideUp"
          style={{
            padding: "var(--space-sm) var(--space-md)",
            fontSize: "var(--size-xs)",
            background: "rgba(184, 68, 85, 0.1)",
            color: "var(--status-error)",
            borderRadius: "var(--radius-md)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            style={{ background: "none", border: "none", color: "var(--status-error)", cursor: "pointer", padding: 4 }}
          >
            x
          </button>
        </div>
      )}

      {/* Edit Form */}
      {editingRoutine && (
        <div
          className="animate-scaleIn"
          style={{
            background: "var(--bg-surface)",
            border: "1px solid var(--gold-dim)",
            borderRadius: "var(--radius-lg)",
            padding: "var(--space-lg)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-md)",
          }}
        >
          <h3 style={{ fontSize: "var(--size-md)", fontWeight: 600, color: "var(--text-gold)" }}>
            {editingId ? t("common.edit") : t("routines.create_custom")}
          </h3>
          <input
            placeholder="Routine name"
            value={editingRoutine.name}
            onChange={(e) => setEditingRoutine({ ...editingRoutine, name: e.target.value })}
            className="input-glow"
            style={{
              width: "100%",
              background: "var(--bg-input)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              color: "var(--text-primary)",
              fontSize: "var(--size-sm)",
              padding: "10px 14px",
              outline: "none",
              fontFamily: "var(--font-sans)",
              transition: "border-color var(--transition-fast), box-shadow var(--transition-fast)",
            }}
          />
          <textarea
            placeholder="Description"
            value={editingRoutine.description}
            onChange={(e) => setEditingRoutine({ ...editingRoutine, description: e.target.value })}
            rows={3}
            className="input-glow"
            style={{
              width: "100%",
              background: "var(--bg-input)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              color: "var(--text-primary)",
              fontSize: "var(--size-sm)",
              padding: "10px 14px",
              outline: "none",
              resize: "none",
              fontFamily: "var(--font-sans)",
              transition: "border-color var(--transition-fast), box-shadow var(--transition-fast)",
            }}
          />
          <input
            placeholder="Schedule (cron: 0 9 * * 1-5 or human: Every weekday at 9 AM)"
            value={editingRoutine.schedule}
            onChange={(e) => setEditingRoutine({ ...editingRoutine, schedule: e.target.value })}
            className="input-glow"
            style={{
              width: "100%",
              background: "var(--bg-input)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              color: "var(--text-primary)",
              fontSize: "var(--size-sm)",
              padding: "10px 14px",
              outline: "none",
              fontFamily: "var(--font-sans)",
              transition: "border-color var(--transition-fast), box-shadow var(--transition-fast)",
            }}
          />
          <div style={{ display: "flex", gap: "var(--space-sm)" }}>
            <button
              onClick={handleSaveRoutine}
              disabled={savingAction === "save"}
              className="btn-gold btn-press"
              style={{
                borderRadius: "var(--radius-md)",
                fontSize: "var(--size-sm)",
                padding: "8px 20px",
                fontFamily: "var(--font-sans)",
                opacity: savingAction === "save" ? 0.5 : 1,
              }}
            >
              {savingAction === "save" ? t("common.loading") : t("common.save")}
            </button>
            <button
              onClick={() => { setEditingRoutine(null); setEditingId(null); }}
              className="btn-ghost btn-press"
              style={{
                borderRadius: "var(--radius-md)",
                fontSize: "var(--size-sm)",
                padding: "8px 20px",
                fontFamily: "var(--font-sans)",
              }}
            >
              {t("common.cancel")}
            </button>
          </div>
        </div>
      )}

      {/* Custom routines */}
      {customRoutines.length > 0 && (
        <div>
          <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", letterSpacing: "0.08em", fontWeight: 500, marginBottom: "var(--space-sm)" }}>
            MY ROUTINES
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
            {customRoutines.map((routine) => (
              <div
                key={routine.id}
                className="card-hover animate-fadeIn"
                style={{
                  background: "var(--bg-surface)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  padding: "var(--space-md)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <p style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-primary)" }}>
                    {routine.name}
                  </p>
                  {routine.description && (
                    <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginTop: 2 }}>
                      {routine.description}
                    </p>
                  )}
                  <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", marginTop: 4 }}>
                    {routine.schedule || "No schedule"}
                  </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
                  <button
                    onClick={() => {
                      setEditingRoutine({ name: routine.name, description: routine.description, schedule: routine.schedule });
                      setEditingId(routine.id);
                    }}
                    className="btn-ghost btn-press"
                    style={{ borderRadius: "var(--radius-md)", padding: "4px 12px", fontSize: "var(--size-xs)", fontFamily: "var(--font-sans)" }}
                  >
                    {t("common.edit")}
                  </button>
                  <button
                    onClick={() => handleDeleteRoutine(routine.id)}
                    disabled={savingAction === `delete-${routine.id}`}
                    style={{
                      background: "transparent",
                      border: "1px solid var(--status-error)",
                      borderRadius: "var(--radius-md)",
                      padding: "4px 12px",
                      fontSize: "var(--size-xs)",
                      color: "var(--status-error)",
                      cursor: "pointer",
                      fontFamily: "var(--font-sans)",
                      opacity: savingAction === `delete-${routine.id}` ? 0.5 : 1,
                    }}
                  >
                    {t("common.delete")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preset grid */}
      <div>
        <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", letterSpacing: "0.08em", fontWeight: 500, marginBottom: "var(--space-sm)" }}>
          TEMPLATES
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          {/* Create Custom Card */}
          <button
            onClick={handleCreateCustom}
            className="card-hover"
            style={{
              background: "transparent",
              border: "1px dashed var(--border)",
              borderRadius: "var(--radius-lg)",
              padding: 24,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "var(--space-sm)",
              cursor: "pointer",
              color: "var(--text-secondary)",
              minHeight: 140,
              fontFamily: "var(--font-sans)",
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span style={{ fontSize: "var(--size-sm)", fontWeight: 500 }}>{t("routines.create_custom")}</span>
            <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)" }}>{t("routines.create_desc")}</span>
          </button>

          {/* Preset Cards */}
          {PRESETS.map((preset) => {
            const isSelected = selectedPreset === preset.titleKey;
            const isEnabled = enabledRoutines[preset.titleKey] ?? false;
            const isSaving = savingAction === preset.titleKey;
            return (
              <div
                key={preset.titleKey}
                className="card-hover"
                style={{
                  background: isSelected ? "var(--bg-surface-alt)" : "var(--bg-surface)",
                  border: `1px solid ${isEnabled ? "var(--gold-dim)" : isSelected ? "var(--gold-dim)" : "var(--border)"}`,
                  borderRadius: "var(--radius-lg)",
                  padding: 20,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: "var(--space-xs)",
                  fontFamily: "var(--font-sans)",
                }}
              >
                <button
                  onClick={() => handlePresetClick(preset)}
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    cursor: "pointer",
                    textAlign: "left",
                    width: "100%",
                    fontFamily: "var(--font-sans)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)", width: "100%" }}>
                    <span style={{ fontSize: "var(--size-md)", fontWeight: 600, color: "var(--text-primary)" }}>
                      {t(preset.titleKey as any)}
                    </span>
                    {preset.popular && (
                      <span style={{
                        background: "var(--bg-surface-alt)",
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius-full)",
                        padding: "2px 8px",
                        fontSize: "var(--size-xs)",
                        color: "var(--text-gold)",
                        fontWeight: 500,
                      }}>
                        {t("routines.popular")}
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", lineHeight: 1.4, display: "block", marginTop: "var(--space-xs)" }}>
                    {t(preset.descKey as any)}
                  </span>
                </button>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", marginTop: "var(--space-xs)" }}>
                  <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)" }}>
                    {preset.schedule}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggle(preset);
                    }}
                    disabled={isSaving}
                    style={{
                      position: "relative",
                      width: 36,
                      height: 20,
                      borderRadius: "var(--radius-full)",
                      background: isEnabled ? "var(--gold)" : "var(--border)",
                      border: "none",
                      cursor: isSaving ? "wait" : "pointer",
                      transition: "background var(--transition-fast)",
                      padding: 0,
                      flexShrink: 0,
                      opacity: isSaving ? 0.5 : 1,
                    }}
                    title={isEnabled ? t("common.enabled") : t("common.disabled")}
                  >
                    <span
                      style={{
                        position: "absolute",
                        top: 2,
                        left: isEnabled ? 18 : 2,
                        width: 16,
                        height: 16,
                        borderRadius: "var(--radius-full)",
                        background: isEnabled ? "var(--bg-base)" : "var(--text-secondary)",
                        transition: "left var(--transition-fast)",
                      }}
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Loading */}
      {loading && routines.length === 0 && (
        <div style={{ textAlign: "center", padding: "var(--space-xl)" }}>
          <span className="animate-pulse" style={{ fontSize: "var(--size-sm)", color: "var(--text-disabled)" }}>
            {t("common.loading")}
          </span>
        </div>
      )}
    </div>
  );
}
