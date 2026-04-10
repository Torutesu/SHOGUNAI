import { RefObject } from "react";
import { useI18n } from "../i18n";

interface SearchBarProps {
  query: string;
  onQueryChange: (q: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
}

function SearchBar({ query, onQueryChange, inputRef }: SearchBarProps) {
  const { t } = useI18n();
  return (
    <div className="px-5 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
      <div
        className="flex items-center gap-3 px-3 py-2"
        role="search"
        style={{ background: "var(--bg-secondary)", border: "1px solid var(--border)" }}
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
          className="flex-1 bg-transparent text-sm outline-none placeholder:opacity-40"
          style={{ color: "var(--text-primary)" }}
          aria-label="Search your Work Memory"
          autoFocus
        />
        {query && (
          <button
            onClick={() => onQueryChange("")}
            className="text-xs px-1.5 py-0.5"
            style={{
              color: "var(--text-secondary)",
              border: "1px solid var(--border)",
            }}
            aria-label={t("search.clear")}
            title={`${t("search.clear")} (Esc)`}
          >
            {t("common.clear")}
          </button>
        )}
      </div>
    </div>
  );
}

export default SearchBar;
