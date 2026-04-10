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

  const handleCopy = async () => {
    await navigator.clipboard.writeText(capture.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await invoke("delete_capture", { id: capture.id });
      onDelete(capture.id);
    } catch (e) {
      console.error("Delete failed:", e);
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const date = new Date(capture.captured_at);

  return (
    <div className="flex h-full flex-col" style={{ background: "var(--bg-primary)" }}>
      <header
        className="flex items-center justify-between border-b px-5 py-3"
        style={{ borderColor: "var(--border)" }}
      >
        <button
          onClick={onClose}
          className="text-xs px-2 py-1 transition-opacity hover:opacity-70"
          style={{ color: "var(--text-secondary)", border: "1px solid var(--border)" }}
        >
          {t("common.back")}
        </button>
        <div className="flex items-center gap-2">
          <button
            onClick={handleCopy}
            className="text-xs px-2 py-1 transition-opacity hover:opacity-80"
            style={{
              background: copied ? "var(--accent)" : "transparent",
              color: copied ? "var(--bg-primary)" : "var(--text-secondary)",
              border: "1px solid var(--border)",
            }}
          >
            {copied ? t("detail.copied") : t("detail.copy")}
          </button>
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="text-xs px-2 py-1 transition-opacity hover:opacity-80"
            style={{
              color: "var(--text-secondary)",
              border: "1px solid var(--border)",
            }}
          >
            {t("common.delete")}
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        <div className="mb-4 flex items-center gap-3">
          <span className="text-sm font-medium" style={{ color: "var(--accent)" }}>
            {capture.app_name}
          </span>
          {capture.window_title && (
            <>
              <span style={{ color: "var(--border)" }}>·</span>
              <span className="text-sm" style={{ color: "var(--text-secondary)" }}>
                {capture.window_title}
              </span>
            </>
          )}
        </div>

        <div className="mb-4 text-xs" style={{ color: "var(--text-secondary)" }}>
          {date.toLocaleDateString("en-US", {
            weekday: "short",
            year: "numeric",
            month: "short",
            day: "numeric",
          })}{" "}
          at{" "}
          {date.toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </div>

        <div
          className="p-4 text-sm leading-relaxed whitespace-pre-wrap"
          style={{
            background: "var(--bg-secondary)",
            border: "1px solid var(--border)",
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
            className="fixed z-50 p-6"
            style={{
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              background: "var(--bg-secondary)",
              border: "1px solid var(--border)",
              minWidth: 320,
            }}
          >
            <h3 className="text-sm font-medium mb-2" style={{ color: "var(--text-primary)" }}>
              {t("detail.delete_title")}
            </h3>
            <p className="text-xs mb-4" style={{ color: "var(--text-secondary)" }}>
              {t("detail.delete_confirm")} The capture from{" "}
              <strong>{capture.app_name}</strong> will be permanently removed.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="text-xs px-4 py-2 transition-opacity hover:opacity-80"
                style={{ color: "var(--text-secondary)", border: "1px solid var(--border)" }}
              >
                {t("common.cancel")}
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="text-xs px-4 py-2 transition-opacity hover:opacity-80 disabled:opacity-50"
                style={{ background: "#ff4444", color: "white" }}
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
