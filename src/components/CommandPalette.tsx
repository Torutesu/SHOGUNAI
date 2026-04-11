import { useState, useMemo } from "react";
import { useI18n } from "../i18n";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate?: (page: string) => void;
}

interface ResultItem {
  icon: string;
  label: string;
  shortcut?: string;
  action: "navigate" | "action";
  target?: string;
}

interface ResultGroup {
  labelKey: string;
  items: ResultItem[];
}

const RESULT_GROUPS: ResultGroup[] = [
  {
    labelKey: "palette.actions",
    items: [
      { icon: "+", label: "New Thread", shortcut: "T", action: "navigate", target: "thread" },
      { icon: "~", label: "Run Morning Briefing", action: "action" },
    ],
  },
  {
    labelKey: "palette.navigation",
    items: [
      { icon: "^", label: "Memory", shortcut: "M", action: "navigate", target: "memory" },
      { icon: "#", label: "Routines", shortcut: "R", action: "navigate", target: "routines" },
    ],
  },
  {
    labelKey: "palette.settings_group",
    items: [
      { icon: "*", label: "API Keys & BYOK", action: "navigate", target: "settings" },
      { icon: "!", label: "Privacy Controls", action: "navigate", target: "settings" },
    ],
  },
];

export default function CommandPalette({ open, onClose, onNavigate }: CommandPaletteProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  if (!open) return null;

  // Filter results based on query
  const filteredGroups = query.trim()
    ? RESULT_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          item.label.toLowerCase().includes(query.toLowerCase())
        ),
      })).filter((group) => group.items.length > 0)
    : RESULT_GROUPS;

  // Flatten items for keyboard navigation
  const flatItems: ResultItem[] = [];
  filteredGroups.forEach((group) => {
    group.items.forEach((item) => flatItems.push(item));
  });

  const handleItemClick = (item: ResultItem) => {
    if (item.action === "navigate" && item.target && onNavigate) {
      onNavigate(item.target);
    } else {
      console.log("[SHOGUN] Action:", item.label);
    }
    setQuery("");
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, flatItems.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter" && activeIndex >= 0 && activeIndex < flatItems.length) {
      e.preventDefault();
      handleItemClick(flatItems[activeIndex]);
    } else if (e.key === "Escape") {
      setQuery("");
      onClose();
    }
  };

  // Track flat index for rendering
  let flatIndex = -1;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={() => {
          setQuery("");
          onClose();
        }}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0, 0, 0, 0.5)",
          zIndex: 9998,
        }}
      />

      {/* Card */}
      <div
        style={{
          position: "fixed",
          top: "15%",
          left: "50%",
          transform: "translateX(-50%)",
          width: 640,
          maxHeight: 480,
          background: "var(--bg-surface)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
          boxShadow: "var(--shadow-lg)",
          zIndex: 9999,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          animation: "scaleIn var(--transition-fast) both",
        }}
      >
        {/* Input */}
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t("palette.placeholder")}
          style={{
            width: "100%",
            padding: "16px 20px",
            background: "transparent",
            border: "none",
            borderBottom: "1px solid var(--border-subtle)",
            color: "var(--text-primary)",
            fontSize: "var(--size-base)",
            fontFamily: "var(--font-sans)",
            outline: "none",
          }}
        />

        {/* Context bar */}
        <div
          style={{
            height: 32,
            padding: "0 20px",
            display: "flex",
            alignItems: "center",
            gap: "var(--space-xs)",
            fontSize: "var(--size-xs)",
            color: "var(--text-secondary)",
          }}
        >
          <span>{t("palette.viewing")}</span>
          <span style={{ color: "var(--text-gold)" }}>[Current App]</span>
        </div>

        {/* Result groups */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            paddingBottom: "var(--space-sm)",
          }}
        >
          {filteredGroups.length === 0 && (
            <div
              style={{
                padding: "var(--space-lg) 20px",
                fontSize: "var(--size-sm)",
                color: "var(--text-disabled)",
                textAlign: "center",
              }}
            >
              No results found
            </div>
          )}
          {filteredGroups.map((group) => (
            <div key={group.labelKey}>
              {/* Group label */}
              <div
                style={{
                  fontSize: "var(--size-xs)",
                  fontWeight: 600,
                  color: "var(--text-disabled)",
                  letterSpacing: "0.05em",
                  textTransform: "uppercase",
                  padding: "8px 20px 4px",
                }}
              >
                {t(group.labelKey as any)}
              </div>

              {/* Items */}
              {group.items.map((item) => {
                flatIndex++;
                const currentFlatIndex = flatIndex;
                const isActive = currentFlatIndex === activeIndex;
                return (
                  <div
                    key={item.label}
                    onMouseEnter={() => setActiveIndex(currentFlatIndex)}
                    onClick={() => handleItemClick(item)}
                    style={{
                      height: 44,
                      padding: "0 20px",
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      cursor: "pointer",
                      background: isActive ? "var(--bg-surface-alt)" : "transparent",
                      borderLeft: isActive ? "2px solid var(--gold)" : "2px solid transparent",
                      transition: "background var(--transition-fast)",
                    }}
                  >
                    {/* Icon placeholder */}
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "var(--size-sm)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {item.icon}
                    </span>

                    {/* Label */}
                    <span
                      style={{
                        flex: 1,
                        fontSize: "var(--size-sm)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {item.label}
                    </span>

                    {/* Shortcut */}
                    {item.shortcut && (
                      <span
                        style={{
                          fontSize: "var(--size-xs)",
                          color: "var(--text-disabled)",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        {item.shortcut}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div
          style={{
            height: 36,
            padding: "0 20px",
            display: "flex",
            alignItems: "center",
            borderTop: "1px solid var(--border-subtle)",
            fontSize: "var(--size-xs)",
            color: "var(--text-disabled)",
          }}
        >
          {t("palette.hint")}
        </div>
      </div>
    </>
  );
}
