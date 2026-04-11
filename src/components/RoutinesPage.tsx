import { useState } from "react";
import { useI18n } from "../i18n";

interface RoutinePreset {
  titleKey: string;
  descKey: string;
  schedule: string;
  popular?: boolean;
}

const PRESETS: RoutinePreset[] = [
  {
    titleKey: "routines.morning",
    descKey: "routines.morning_desc",
    schedule: "Every day at 7:00 AM",
    popular: true,
  },
  {
    titleKey: "routines.eod",
    descKey: "routines.eod_desc",
    schedule: "Weekdays at 6:00 PM",
  },
  {
    titleKey: "routines.weekly",
    descKey: "routines.weekly_desc",
    schedule: "Every Monday at 9:00 AM",
  },
  {
    titleKey: "routines.agent_digest",
    descKey: "routines.agent_digest_desc",
    schedule: "Every day at 8:00 PM",
  },
  {
    titleKey: "routines.comm_review",
    descKey: "routines.comm_review_desc",
    schedule: "Weekdays at 5:00 PM",
  },
  {
    titleKey: "routines.monthly",
    descKey: "routines.monthly_desc",
    schedule: "1st of each month at 9:00 AM",
  },
];

interface RoutineFormData {
  name: string;
  description: string;
  schedule: string;
}

export default function RoutinesPage() {
  const { t } = useI18n();
  const [enabledRoutines, setEnabledRoutines] = useState<Record<string, boolean>>({});
  const [editingRoutine, setEditingRoutine] = useState<RoutineFormData | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);

  const handleToggle = (key: string) => {
    setEnabledRoutines((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handlePresetClick = (preset: RoutinePreset) => {
    if (selectedPreset === preset.titleKey) {
      setSelectedPreset(null);
    } else {
      setSelectedPreset(preset.titleKey);
    }
  };

  const handleCreateCustom = () => {
    setEditingRoutine({ name: "", description: "", schedule: "" });
    setSelectedPreset(null);
  };

  const handleNewRoutine = () => {
    setEditingRoutine({ name: "", description: "", schedule: "" });
    setSelectedPreset(null);
  };

  const handleSaveRoutine = () => {
    if (!editingRoutine) return;
    console.log("[SHOGUN] Save routine:", editingRoutine);
    setEditingRoutine(null);
  };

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
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <h1
          style={{
            fontSize: "var(--size-lg)",
            fontWeight: 600,
            color: "var(--text-primary)",
          }}
        >
          {t("routines.title")}
        </h1>
        <button
          onClick={handleNewRoutine}
          style={{
            background: "transparent",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)",
            padding: "8px 16px",
            color: "var(--text-primary)",
            fontSize: "var(--size-sm)",
            cursor: "pointer",
            fontFamily: "var(--font-sans)",
            transition: "border-color var(--transition-fast)",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = "var(--gold-dim)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = "var(--border)";
          }}
        >
          {t("routines.new")}
        </button>
      </div>

      {/* Edit Form */}
      {editingRoutine && (
        <div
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
          <h3
            style={{
              fontSize: "var(--size-md)",
              fontWeight: 600,
              color: "var(--text-gold)",
            }}
          >
            {editingRoutine.name ? t("common.edit") : t("routines.create_custom")}
          </h3>
          <input
            placeholder="Routine name"
            value={editingRoutine.name}
            onChange={(e) =>
              setEditingRoutine({ ...editingRoutine, name: e.target.value })
            }
            style={{
              width: "100%",
              background: "var(--bg-input, var(--bg-base))",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-sm)",
              color: "var(--text-primary)",
              fontSize: "var(--size-sm)",
              padding: "8px 12px",
              outline: "none",
              fontFamily: "var(--font-sans)",
            }}
          />
          <textarea
            placeholder="Description"
            value={editingRoutine.description}
            onChange={(e) =>
              setEditingRoutine({ ...editingRoutine, description: e.target.value })
            }
            rows={3}
            style={{
              width: "100%",
              background: "var(--bg-input, var(--bg-base))",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-sm)",
              color: "var(--text-primary)",
              fontSize: "var(--size-sm)",
              padding: "8px 12px",
              outline: "none",
              resize: "none",
              fontFamily: "var(--font-sans)",
            }}
          />
          <input
            placeholder="Schedule (e.g. 0 9 * * 1-5 or 'Every day at 7:00 AM')"
            value={editingRoutine.schedule}
            onChange={(e) =>
              setEditingRoutine({ ...editingRoutine, schedule: e.target.value })
            }
            style={{
              width: "100%",
              background: "var(--bg-input, var(--bg-base))",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-sm)",
              color: "var(--text-primary)",
              fontSize: "var(--size-sm)",
              padding: "8px 12px",
              outline: "none",
              fontFamily: "var(--font-sans)",
            }}
          />
          <div style={{ display: "flex", gap: "var(--space-sm)" }}>
            <button
              onClick={handleSaveRoutine}
              style={{
                background: "var(--gold)",
                color: "var(--bg-base)",
                border: "none",
                borderRadius: "var(--radius-sm)",
                fontSize: "var(--size-sm)",
                fontWeight: 600,
                padding: "8px 20px",
                cursor: "pointer",
                transition: "var(--transition-fast)",
              }}
            >
              {t("common.save")}
            </button>
            <button
              onClick={() => setEditingRoutine(null)}
              style={{
                background: "none",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-sm)",
                color: "var(--text-secondary)",
                fontSize: "var(--size-sm)",
                padding: "8px 20px",
                cursor: "pointer",
                transition: "var(--transition-fast)",
              }}
            >
              {t("common.cancel")}
            </button>
          </div>
        </div>
      )}

      {/* 2-column grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
        }}
      >
        {/* Create Custom Card */}
        <button
          onClick={handleCreateCustom}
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
            transition: "border-color var(--transition-fast)",
            minHeight: 140,
            fontFamily: "var(--font-sans)",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = "var(--gold-dim)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = "var(--border)";
          }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span style={{ fontSize: "var(--size-sm)", fontWeight: 500 }}>
            {t("routines.create_custom")}
          </span>
          <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)" }}>
            {t("routines.create_desc")}
          </span>
        </button>

        {/* Preset Cards */}
        {PRESETS.map((preset) => {
          const isSelected = selectedPreset === preset.titleKey;
          const isEnabled = enabledRoutines[preset.titleKey] ?? false;
          return (
            <div
              key={preset.titleKey}
              style={{
                background: isSelected ? "var(--bg-surface-alt)" : "var(--bg-surface)",
                border: `1px solid ${isSelected ? "var(--gold-dim)" : "var(--border)"}`,
                borderRadius: "var(--radius-lg)",
                padding: 20,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: "var(--space-xs)",
                transition: "border-color var(--transition-fast)",
                fontFamily: "var(--font-sans)",
              }}
            >
              {/* Clickable area */}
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
                {/* Title row with optional Popular badge */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-sm)",
                    width: "100%",
                  }}
                >
                  <span
                    style={{
                      fontSize: "var(--size-md)",
                      fontWeight: 600,
                      color: "var(--text-primary)",
                    }}
                  >
                    {t(preset.titleKey as any)}
                  </span>
                  {preset.popular && (
                    <span
                      style={{
                        background: "var(--bg-surface-alt)",
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius-full)",
                        padding: "2px 8px",
                        fontSize: "var(--size-xs)",
                        color: "var(--text-gold)",
                        fontWeight: 500,
                      }}
                    >
                      {t("routines.popular")}
                    </span>
                  )}
                </div>

                {/* Description */}
                <span
                  style={{
                    fontSize: "var(--size-sm)",
                    color: "var(--text-secondary)",
                    lineHeight: 1.4,
                    display: "block",
                    marginTop: "var(--space-xs)",
                  }}
                >
                  {t(preset.descKey as any)}
                </span>
              </button>

              {/* Schedule + Toggle row */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                  marginTop: "var(--space-xs)",
                }}
              >
                <span
                  style={{
                    fontSize: "var(--size-xs)",
                    color: "var(--text-disabled)",
                  }}
                >
                  {preset.schedule}
                </span>
                {/* Enable/Disable toggle */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggle(preset.titleKey);
                  }}
                  style={{
                    position: "relative",
                    width: 36,
                    height: 20,
                    borderRadius: "var(--radius-full)",
                    background: isEnabled ? "var(--gold)" : "var(--border)",
                    border: "none",
                    cursor: "pointer",
                    transition: "var(--transition-fast)",
                    padding: 0,
                    flexShrink: 0,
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
                      transition: "var(--transition-fast)",
                    }}
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
