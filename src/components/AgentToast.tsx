import { useEffect, useRef } from "react";
import { useI18n } from "../i18n";

interface AgentToastProps {
  visible: boolean;
  title: string;
  preview: string;
  icon?: string;
  onApprove: () => void;
  onEdit: () => void;
  onDismiss: () => void;
}

export default function AgentToast({
  visible,
  title,
  preview,
  icon,
  onApprove,
  onEdit,
  onDismiss,
}: AgentToastProps) {
  const { t } = useI18n();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!visible) return;
    timeoutRef.current = setTimeout(() => {
      onDismiss();
    }, 30000);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [visible, onDismiss]);

  if (!visible) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: 24,
        right: 24,
        width: 380,
        background: "var(--bg-surface)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-lg)",
        boxShadow: "var(--shadow-lg), var(--shadow-glow)",
        padding: 16,
        zIndex: 100,
        animation: "slideUp 200ms ease-out both, fadeIn 200ms ease-out both",
        overflow: "hidden",
        fontFamily: "var(--font-sans)",
      }}
    >
      {/* Header row */}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {icon && (
          <span style={{ fontSize: 20, color: "var(--gold)", lineHeight: 1, flexShrink: 0 }}>
            {icon}
          </span>
        )}
        <span
          style={{
            fontSize: "var(--size-sm)",
            fontWeight: 600,
            color: "var(--text-primary)",
          }}
        >
          {title}
        </span>
      </div>

      {/* Preview text */}
      <div
        style={{
          marginTop: 6,
          fontSize: "var(--size-sm)",
          color: "var(--text-secondary)",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
          lineHeight: 1.5,
        }}
      >
        {preview}
      </div>

      {/* Button row */}
      <div style={{ marginTop: 12, display: "flex", gap: 8, alignItems: "center" }}>
        <button
          onClick={onApprove}
          style={{
            background: "var(--gold)",
            color: "#0A0A0A",
            border: "none",
            borderRadius: "var(--radius-md)",
            padding: "6px 16px",
            fontSize: "var(--size-sm)",
            fontWeight: 600,
            cursor: "pointer",
            fontFamily: "var(--font-sans)",
          }}
        >
          {t("toast.send")} / {t("toast.execute")}
        </button>
        <button
          onClick={onEdit}
          style={{
            background: "transparent",
            color: "var(--text-primary)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)",
            padding: "6px 16px",
            fontSize: "var(--size-sm)",
            fontWeight: 500,
            cursor: "pointer",
            fontFamily: "var(--font-sans)",
          }}
        >
          {t("common.edit")}
        </button>
        <button
          onClick={onDismiss}
          style={{
            background: "transparent",
            color: "var(--text-disabled)",
            border: "none",
            padding: "6px 8px",
            fontSize: "var(--size-sm)",
            cursor: "pointer",
            fontFamily: "var(--font-sans)",
          }}
        >
          {t("toast.dismiss")}
        </button>
      </div>

      {/* Timeout bar */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 2,
          background: "var(--gold)",
          animation: "toastTimeout 30s linear forwards",
        }}
      />

      <style>{`
        @keyframes toastTimeout {
          from { transform: scaleX(1); transform-origin: left; opacity: 1; }
          to   { transform: scaleX(0); transform-origin: left; opacity: 0; }
        }
      `}</style>
    </div>
  );
}
