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

export default function RoutinesPage() {
  const { t } = useI18n();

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
        {PRESETS.map((preset) => (
          <button
            key={preset.titleKey}
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              padding: 20,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: "var(--space-xs)",
              cursor: "pointer",
              textAlign: "left",
              transition: "border-color var(--transition-fast)",
              fontFamily: "var(--font-sans)",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = "var(--gold-dim)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "var(--border)";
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
              }}
            >
              {t(preset.descKey as any)}
            </span>

            {/* Schedule */}
            <span
              style={{
                fontSize: "var(--size-xs)",
                color: "var(--text-disabled)",
                marginTop: "var(--space-xs)",
              }}
            >
              {preset.schedule}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
