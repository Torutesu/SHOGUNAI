import { useState } from "react";
import { useI18n } from "../i18n";

interface HomePageProps {
  onSend?: (text: string) => void;
}

export default function HomePage({ onSend }: HomePageProps) {
  const { t } = useI18n();
  const [inputValue, setInputValue] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [agentMode, setAgentMode] = useState(true);
  const [memoryMode, setMemoryMode] = useState(false);

  const suggestions = [
    t("home.suggest_draft"),
    t("home.suggest_summary"),
    t("home.suggest_briefing"),
    t("home.suggest_memory"),
  ];

  const handleSend = () => {
    const text = inputValue.trim();
    if (!text) return;
    if (onSend) {
      onSend(text);
    }
    setInputValue("");
  };

  const handleSuggestionClick = (text: string) => {
    setInputValue(text);
    if (onSend) {
      onSend(text);
    }
    setInputValue("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
        padding: "var(--space-xl)",
        gap: "var(--space-lg)",
      }}
    >
      {/* Title */}
      <h1
        style={{
          fontSize: "var(--size-xl)",
          fontWeight: 600,
          color: "var(--text-primary)",
          textAlign: "center",
          lineHeight: 1.3,
        }}
      >
        {t("home.title")}
      </h1>

      {/* Input Box */}
      <div style={{ width: "100%", maxWidth: 720 }}>
        <textarea
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onFocus={() => setInputFocused(true)}
          onBlur={() => setInputFocused(false)}
          onKeyDown={handleKeyDown}
          placeholder={t("home.placeholder")}
          rows={3}
          style={{
            width: "100%",
            background: "var(--bg-surface)",
            border: `1px solid ${inputFocused ? "var(--gold)" : "var(--border)"}`,
            borderRadius: "var(--radius-lg)",
            padding: "16px 20px",
            color: "var(--text-primary)",
            fontSize: "var(--size-base)",
            fontFamily: "var(--font-sans)",
            resize: "none",
            outline: "none",
            boxShadow: inputFocused ? "var(--shadow-glow)" : "none",
            transition: "border-color var(--transition-fast), box-shadow var(--transition-fast)",
          }}
        />

        {/* Toolbar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-sm)",
            marginTop: "var(--space-sm)",
          }}
        >
          {/* Attach button */}
          <button
            onClick={() => console.log("[SHOGUN] Attach: coming soon")}
            title={t("common.coming_soon")}
            style={{
              background: "transparent",
              border: `1px solid var(--border)`,
              borderRadius: "var(--radius-md)",
              padding: "6px 10px",
              color: "var(--text-secondary)",
              fontSize: "var(--size-sm)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            + Attach
          </button>

          {/* Context button */}
          <button
            onClick={() => console.log("[SHOGUN] Context: coming soon")}
            title={t("common.coming_soon")}
            style={{
              background: "transparent",
              border: `1px solid var(--border)`,
              borderRadius: "var(--radius-md)",
              padding: "6px 10px",
              color: "var(--text-secondary)",
              fontSize: "var(--size-sm)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            Context
          </button>

          {/* Agent mode pill */}
          <button
            onClick={() => setAgentMode(!agentMode)}
            style={{
              background: agentMode ? "var(--gold)" : "transparent",
              color: agentMode ? "#0A0A0A" : "var(--text-secondary)",
              border: `1px solid ${agentMode ? "var(--gold)" : "var(--border)"}`,
              borderRadius: "var(--radius-full)",
              padding: "4px 14px",
              fontSize: "var(--size-sm)",
              fontWeight: 500,
              cursor: "pointer",
              transition: "all var(--transition-fast)",
            }}
          >
            {t("home.mode_agent")}
          </button>

          {/* Memory mode pill */}
          <button
            onClick={() => setMemoryMode(!memoryMode)}
            style={{
              background: memoryMode ? "var(--gold)" : "transparent",
              color: memoryMode ? "#0A0A0A" : "var(--text-secondary)",
              border: `1px solid ${memoryMode ? "var(--gold)" : "var(--border)"}`,
              borderRadius: "var(--radius-full)",
              padding: "4px 14px",
              fontSize: "var(--size-sm)",
              fontWeight: 500,
              cursor: "pointer",
              transition: "all var(--transition-fast)",
            }}
          >
            {t("home.mode_memory")}
          </button>

          {/* Spacer */}
          <div style={{ flex: 1 }} />

          {/* Mic icon */}
          <button
            onClick={() => console.log("[SHOGUN] Voice input: coming soon")}
            title={t("common.coming_soon")}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-secondary)",
              fontSize: 18,
              cursor: "pointer",
              padding: 4,
              display: "flex",
              alignItems: "center",
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </svg>
          </button>

          {/* Send button */}
          <button
            onClick={handleSend}
            title="Send"
            style={{
              background: "var(--gold)",
              border: "none",
              borderRadius: "var(--radius-full)",
              width: 36,
              height: 36,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#0A0A0A",
              opacity: inputValue.trim() ? 1 : 0.5,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
          </button>
        </div>
      </div>

      {/* Suggest Cards 2x2 Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "var(--space-sm)",
          width: "100%",
          maxWidth: 720,
        }}
      >
        {suggestions.map((text, i) => (
          <button
            key={i}
            onClick={() => handleSuggestionClick(text)}
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              padding: "12px 16px",
              color: "var(--text-primary)",
              fontSize: "var(--size-sm)",
              textAlign: "left",
              cursor: "pointer",
              transition: "background var(--transition-fast), border-color var(--transition-fast)",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--bg-surface-alt)";
              e.currentTarget.style.borderColor = "var(--gold-dim)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "var(--bg-surface)";
              e.currentTarget.style.borderColor = "var(--border)";
            }}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
