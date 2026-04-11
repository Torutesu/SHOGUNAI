import { useI18n } from "../i18n";

interface FocusModeProps {
  open: boolean;
  taskName: string;
  contextNote?: string;
  onComplete: () => void;
  onViewOther: () => void;
  onClose: () => void;
}

export default function FocusMode({
  open,
  taskName,
  contextNote,
  onComplete,
  onViewOther,
  onClose,
}: FocusModeProps) {
  const { t } = useI18n();

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(10,10,10,0.95)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "var(--font-sans)",
      }}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        style={{
          position: "absolute",
          top: 24,
          right: 24,
          background: "transparent",
          border: "none",
          color: "var(--text-disabled)",
          fontSize: "var(--size-md)",
          cursor: "pointer",
          lineHeight: 1,
          padding: 8,
          transition: "color var(--transition-fast)",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.color = "var(--text-primary)")}
        onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text-disabled)")}
      >
        ×
      </button>

      {/* Center card */}
      <div
        style={{
          maxWidth: 480,
          width: "100%",
          background: "var(--bg-surface)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
          padding: 40,
          boxShadow: "var(--shadow-glow)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        {/* FOCUS label */}
        <div
          style={{
            fontSize: "var(--size-xs)",
            fontWeight: 600,
            color: "var(--text-gold)",
            letterSpacing: "0.12em",
            marginBottom: "var(--space-md)",
          }}
        >
          {t("focus.label")}
        </div>

        {/* Task name */}
        <div
          style={{
            fontSize: "var(--size-xl)",
            fontWeight: 600,
            color: "var(--text-primary)",
            textAlign: "center",
            lineHeight: 1.3,
          }}
        >
          {taskName}
        </div>

        {/* Context note */}
        {contextNote && (
          <div
            style={{
              fontSize: "var(--size-sm)",
              color: "var(--text-secondary)",
              marginTop: "var(--space-sm)",
              textAlign: "center",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              lineHeight: 1.5,
            }}
          >
            {contextNote}
          </div>
        )}

        {/* Complete button */}
        <button
          onClick={onComplete}
          style={{
            marginTop: 32,
            width: "100%",
            background: "var(--gold)",
            color: "#0A0A0A",
            border: "none",
            borderRadius: "var(--radius-md)",
            height: 44,
            fontSize: "var(--size-base)",
            fontWeight: 600,
            cursor: "pointer",
            fontFamily: "var(--font-sans)",
          }}
        >
          {t("focus.done")}
        </button>

        {/* View other tasks */}
        <div
          onClick={onViewOther}
          style={{
            marginTop: "var(--space-sm)",
            fontSize: "var(--size-xs)",
            color: "var(--text-disabled)",
            cursor: "pointer",
            alignSelf: "flex-end",
          }}
        >
          {t("focus.other_tasks")}
        </div>
      </div>
    </div>
  );
}
