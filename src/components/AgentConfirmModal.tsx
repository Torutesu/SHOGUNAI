import type { AgentAction } from "../types/agent";

interface AgentConfirmModalProps {
  action: AgentAction;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * L3 confirmation modal — requires explicit user confirmation before executing
 * irreversible actions (send email, post Slack, create calendar event).
 */
function AgentConfirmModal({ action, onConfirm, onCancel }: AgentConfirmModalProps) {
  return (
    <>
      <div
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 9998 }}
        onClick={onCancel}
      />
      <div
        style={{
          position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)",
          zIndex: 9999, width: 440, background: "var(--bg-surface)",
          border: "1px solid var(--border)", borderRadius: "var(--radius-lg)",
          boxShadow: "var(--shadow-lg)", padding: 32,
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <span style={{
            padding: "2px 8px", fontSize: 10, fontWeight: 700, fontFamily: "var(--font-mono)",
            color: "var(--status-error)", background: "rgba(184,68,85,0.12)",
            borderRadius: "var(--radius-sm)", letterSpacing: "0.05em",
          }}>
            L3
          </span>
          <span style={{ fontSize: "var(--size-md)", fontWeight: 600, color: "var(--text-primary)" }}>
            {action.title}
          </span>
        </div>

        {/* Agent info */}
        <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", margin: "0 0 12px" }}>
          {action.agent_name} &middot; {action.action_type}
        </p>

        {/* Preview */}
        <div style={{
          padding: 16, background: "var(--bg-base)", borderRadius: "var(--radius-md)",
          fontSize: "var(--size-sm)", color: "var(--text-primary)", lineHeight: 1.6,
          marginBottom: 20, maxHeight: 200, overflowY: "auto", whiteSpace: "pre-wrap",
        }}>
          {action.preview || action.payload}
        </div>

        {/* Warning */}
        <p style={{ fontSize: "var(--size-xs)", color: "var(--status-warn)", margin: "0 0 20px" }}>
          This action will be executed immediately and cannot be undone.
        </p>

        {/* Buttons */}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button
            onClick={onCancel}
            style={{
              padding: "8px 20px", fontSize: "var(--size-sm)", fontWeight: 500,
              background: "transparent", border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)", color: "var(--text-secondary)", cursor: "pointer",
            }}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            style={{
              padding: "8px 20px", fontSize: "var(--size-sm)", fontWeight: 600,
              background: "var(--gold)", border: "none",
              borderRadius: "var(--radius-md)", color: "var(--bg-base)", cursor: "pointer",
            }}
          >
            Confirm & Execute
          </button>
        </div>
      </div>
    </>
  );
}

export default AgentConfirmModal;
