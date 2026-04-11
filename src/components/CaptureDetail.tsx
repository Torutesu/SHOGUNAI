import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";

interface Capture {
  id: number;
  app_name: string;
  window_title: string;
  content: string;
  captured_at: string;
}

function CaptureDetail({
  capture,
  onClose,
  onDelete,
}: {
  capture: Capture;
  onClose: () => void;
  onDelete: (id: number) => void;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(capture.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await invoke("delete_capture", { id: capture.id });
      onDelete(capture.id);
    } catch (e) {
      console.error("Delete failed:", e);
      setDeleteError(e instanceof Error ? e.message : "Failed to delete capture");
      setDeleting(false);
    }
  };

  const date = new Date(capture.captured_at);

  return (
    <div className="flex h-full flex-col" style={{ background: "var(--bg-base)" }}>
      {/* Header */}
      <header
        className="flex items-center justify-between border-b"
        style={{ borderColor: "var(--border)", padding: "var(--space-sm) var(--space-md)" }}
      >
        <button
          onClick={onClose}
          style={{
            fontSize: "var(--size-xs)",
            color: "var(--text-secondary)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)",
            padding: "var(--space-xs) var(--space-sm)",
            background: "transparent",
            cursor: "pointer",
            transition: "background var(--transition-fast)",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          {t("common.back")}
        </button>
        <div className="flex items-center" style={{ gap: "var(--space-sm)" }}>
          <button
            onClick={handleCopy}
            style={{
              fontSize: "var(--size-xs)",
              background: copied ? "var(--gold)" : "transparent",
              color: copied ? "var(--bg-base)" : "var(--text-secondary)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              padding: "var(--space-xs) var(--space-sm)",
              cursor: "pointer",
              transition: "all var(--transition-fast)",
            }}
          >
            {copied ? t("detail.copied") : t("detail.copy")}
          </button>
          <button
            onClick={() => setShowDeleteConfirm(true)}
            style={{
              fontSize: "var(--size-xs)",
              color: "var(--text-secondary)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              padding: "var(--space-xs) var(--space-sm)",
              background: "transparent",
              cursor: "pointer",
              transition: "background var(--transition-fast)",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
          >
            {t("common.delete")}
          </button>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto" style={{ padding: "var(--space-lg) var(--space-md)" }}>
        <div className="flex items-center" style={{ gap: "var(--space-sm)", marginBottom: "var(--space-md)" }}>
          <span style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-gold)" }}>
            {capture.app_name}
          </span>
          {capture.window_title && (
            <>
              <span style={{ color: "var(--border)" }}>·</span>
              <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
                {capture.window_title}
              </span>
            </>
          )}
        </div>

        <div style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", marginBottom: "var(--space-md)" }}>
          {date.toLocaleDateString("en-US", { weekday: "short", year: "numeric", month: "short", day: "numeric" })}{" "}
          at {date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </div>

        <div
          style={{
            padding: "var(--space-md)",
            fontSize: "var(--size-sm)",
            lineHeight: 1.6,
            whiteSpace: "pre-wrap",
            background: "var(--bg-surface)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)",
            color: "var(--text-primary)",
          }}
        >
          {capture.content}
        </div>
      </div>

      {/* Delete confirmation modal */}
      {showDeleteConfirm && (
        <>
          <div
            className="fixed inset-0 z-40"
            style={{ background: "rgba(0,0,0,0.5)" }}
            onClick={() => setShowDeleteConfirm(false)}
          />
          <div
            className="fixed z-50 animate-scaleIn"
            style={{
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              background: "var(--bg-surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              boxShadow: "var(--shadow-lg)",
              padding: "var(--space-lg)",
              minWidth: 340,
            }}
          >
            <h3 style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-primary)", marginBottom: "var(--space-sm)" }}>
              {t("detail.delete_title")}
            </h3>
            <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginBottom: "var(--space-md)" }}>
              {t("detail.delete_confirm")}
            </p>
            {deleteError && (
              <p
                className="animate-slideUp"
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--status-error)",
                  background: "rgba(184, 68, 85, 0.1)",
                  padding: "var(--space-xs) var(--space-sm)",
                  borderRadius: "var(--radius-sm)",
                  marginBottom: "var(--space-sm)",
                }}
              >
                {deleteError}
              </p>
            )}
            <div className="flex justify-end" style={{ gap: "var(--space-sm)" }}>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--text-secondary)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  padding: "6px var(--space-md)",
                  background: "transparent",
                  cursor: "pointer",
                }}
              >
                {t("common.cancel")}
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                style={{
                  fontSize: "var(--size-xs)",
                  background: "var(--status-error)",
                  color: "white",
                  border: "none",
                  borderRadius: "var(--radius-md)",
                  padding: "6px var(--space-md)",
                  cursor: "pointer",
                  opacity: deleting ? 0.5 : 1,
                }}
              >
                {deleting ? t("detail.deleting") : t("common.delete")}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default CaptureDetail;
