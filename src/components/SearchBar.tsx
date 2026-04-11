import { RefObject, useState } from "react";
import { useI18n } from "../i18n";

interface SearchBarProps {
  query: string;
  onQueryChange: (q: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
}

function SearchBar({ query, onQueryChange, inputRef }: SearchBarProps) {
  const { t } = useI18n();
  const [focused, setFocused] = useState(false);

  return (
    <div
      style={{
        padding: "var(--space-md)",
        borderBottom: "1px solid var(--border)",
      }}
    >
      <div
        role="search"
        aria-label={t("search.placeholder")}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          padding: "10px 14px",
          background: "var(--bg-surface)",
          border: "1px solid var(--border)",
          borderColor: focused ? "var(--gold)" : "var(--border)",
          borderRadius: "var(--radius-md)",
          boxShadow: focused ? "var(--shadow-glow)" : "none",
          transition: `border-color var(--transition-fast), box-shadow var(--transition-fast)`,
        }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          style={{ color: "var(--text-secondary)", flexShrink: 0 }}
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
        </svg>
        <input
          ref={inputRef}
          type="search"
          placeholder={`${t("search.placeholder")} (⌘K)`}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-label={t("search.placeholder")}
          autoFocus
          style={{
            flex: 1,
            background: "transparent",
            border: "none",
            outline: "none",
            fontSize: "var(--size-base)",
            fontFamily: "var(--font-sans)",
            color: "var(--text-primary)",
            lineHeight: 1.6,
          }}
        />
        {query && (
          <button
            onClick={() => onQueryChange("")}
            aria-label={t("search.clear")}
            title={`${t("search.clear")} (Esc)`}
            style={{
              fontSize: "var(--size-xs)",
              fontFamily: "var(--font-sans)",
              color: "var(--text-secondary)",
              background: "var(--bg-surface-alt)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              padding: "4px 8px",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {t("common.clear")}
          </button>
        )}
      </div>
      <style>{`
        input[type="search"]::placeholder {
          color: var(--text-disabled);
        }
        input[type="search"]::-webkit-search-cancel-button {
          display: none;
        }
      `}</style>
    </div>
  );
}

export default SearchBar;
