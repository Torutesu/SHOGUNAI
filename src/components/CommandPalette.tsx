import { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate?: (page: string) => void;
  onNewThread?: () => void;
  currentThreadTitle?: string;
  onDeleteThread?: () => void;
}

interface StaticItem {
  icon: string;
  label: string;
  shortcut?: string;
  action: () => void;
  comingSoon?: boolean;
}

interface StaticGroup {
  label: string;
  items: StaticItem[];
}

interface MemoryResult {
  id: number;
  app_name: string;
  window_title: string;
  content: string;
  captured_at: string;
}

export default function CommandPalette({
  open,
  onClose,
  onNavigate,
  onNewThread,
  currentThreadTitle,
  onDeleteThread,
}: CommandPaletteProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [memoryResults, setMemoryResults] = useState<MemoryResult[]>([]);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = useCallback(() => {
    setQuery("");
    setActiveIndex(0);
    setMemoryResults([]);
    onClose();
  }, [onClose]);

  const nav = useCallback(
    (page: string) => {
      if (onNavigate) onNavigate(page);
      close();
    },
    [onNavigate, close]
  );

  // Build static groups
  const buildGroups = useCallback((): StaticGroup[] => {
    const groups: StaticGroup[] = [];

    // Actions
    groups.push({
      label: t("palette.actions" as any),
      items: [
        {
          icon: "\u{1F4DD}",
          label: "New Meeting Note",
          action: () => nav("meetings"),
        },
        {
          icon: "\u{1F4AC}",
          label: "New Chat",
          shortcut: "\u2318N",
          action: () => {
            if (onNewThread) onNewThread();
            close();
          },
        },
      ],
    });

    // Current thread actions
    if (currentThreadTitle) {
      groups.push({
        label: currentThreadTitle,
        items: [
          {
            icon: "\u2B50",
            label: "Star Chat",
            action: () => {},
            comingSoon: true,
          },
          {
            icon: "\u2197\uFE0F",
            label: "Share Chat",
            action: () => {},
            comingSoon: true,
          },
          {
            icon: "\u{1F5D1}",
            label: "Delete Chat",
            action: () => {
              if (onDeleteThread) onDeleteThread();
              close();
            },
          },
          {
            icon: "\u{1F4C4}",
            label: "Export Chat as Markdown",
            action: () => {},
            comingSoon: true,
          },
        ],
      });
    }

    // Navigation
    groups.push({
      label: t("palette.navigation" as any),
      items: [
        {
          icon: "\u{1F4AC}",
          label: "Chats",
          action: () => nav("thread"),
        },
        {
          icon: "\u{1F504}",
          label: "Routines",
          action: () => nav("routines"),
        },
        {
          icon: "\u{1F4CB}",
          label: "Meeting Notes",
          action: () => nav("meetings"),
        },
        {
          icon: "\u{1F9E0}",
          label: "Memory",
          action: () => nav("memory"),
        },
        {
          icon: "\u26A1",
          label: "Agents",
          action: () => nav("agents"),
        },
      ],
    });

    return groups;
  }, [t, currentThreadTitle, onNewThread, onDeleteThread, nav, close]);

  // Search memory with debounce
  useEffect(() => {
    if (!open) return;
    if (!query.trim()) {
      setMemoryResults([]);
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setMemoryLoading(true);
      try {
        const results = await invoke<MemoryResult[]>("search_captures", {
          query: query.trim(),
          limit: 5,
        });
        setMemoryResults(results);
      } catch {
        setMemoryResults([]);
      } finally {
        setMemoryLoading(false);
      }
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, open]);

  // Reset state when opened
  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setMemoryResults([]);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  if (!open) return null;

  const groups = buildGroups();

  // Filter static items when query is present
  const filteredGroups = query.trim()
    ? groups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) =>
            item.label.toLowerCase().includes(query.toLowerCase())
          ),
        }))
        .filter((group) => group.items.length > 0)
    : groups;

  // Build flat list for keyboard nav: static items + memory results
  type FlatEntry =
    | { type: "static"; item: StaticItem }
    | { type: "memory"; result: MemoryResult };

  const flatEntries: FlatEntry[] = [];
  filteredGroups.forEach((group) => {
    group.items.forEach((item) => flatEntries.push({ type: "static", item }));
  });
  if (query.trim()) {
    memoryResults.forEach((result) =>
      flatEntries.push({ type: "memory", result })
    );
  }

  const handleSelect = (entry: FlatEntry) => {
    if (entry.type === "static") {
      if (entry.item.comingSoon) return;
      entry.item.action();
    } else {
      // Navigate to memory page on memory result click
      nav("memory");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, flatEntries.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < flatEntries.length) {
        handleSelect(flatEntries[activeIndex]);
      }
    } else if (e.key === "Escape") {
      close();
    }
  };

  // Render helpers
  let flatIndex = -1;

  const renderItem = (
    icon: string,
    label: string,
    shortcut?: string,
    comingSoon?: boolean
  ) => {
    flatIndex++;
    const currentIdx = flatIndex;
    const isActive = currentIdx === activeIndex;
    return (
      <div
        key={`${label}-${currentIdx}`}
        onMouseEnter={() => setActiveIndex(currentIdx)}
        onClick={() => handleSelect(flatEntries[currentIdx])}
        style={{
          height: 40,
          padding: "0 18px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          cursor: comingSoon ? "default" : "pointer",
          background: isActive ? "var(--bg-surface-alt)" : "transparent",
          transition: "background var(--transition-fast)",
          opacity: comingSoon ? 0.4 : 1,
        }}
      >
        <span
          style={{
            width: 16,
            height: 16,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 14,
            color: "var(--text-secondary)",
            flexShrink: 0,
          }}
        >
          {icon}
        </span>
        <span
          style={{
            flex: 1,
            fontSize: "var(--size-sm)",
            color: "var(--text-primary)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {label}
        </span>
        {comingSoon && (
          <span
            style={{
              fontSize: "var(--size-xs)",
              color: "var(--text-disabled)",
            }}
          >
            {t("palette.coming_soon" as any)}
          </span>
        )}
        {shortcut && !comingSoon && (
          <span
            style={{
              fontSize: "var(--size-xs)",
              color: "var(--text-disabled)",
              fontFamily: "var(--font-mono)",
            }}
          >
            {shortcut}
          </span>
        )}
      </div>
    );
  };

  const hasResults = filteredGroups.length > 0 || memoryResults.length > 0;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={close}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0, 0, 0, 0.3)",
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
          width: 560,
          maxHeight: 500,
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
          ref={inputRef}
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t("palette.placeholder" as any)}
          style={{
            width: "100%",
            padding: "14px 18px",
            background: "transparent",
            border: "none",
            borderBottom: hasResults
              ? "none"
              : "1px solid var(--border-subtle)",
            color: "var(--text-primary)",
            fontSize: "var(--size-base)",
            fontFamily: "var(--font-sans)",
            outline: "none",
          }}
        />

        {/* Result groups */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            paddingBottom: "var(--space-xs)",
          }}
        >
          {!hasResults && query.trim() && !memoryLoading && (
            <div
              style={{
                padding: "var(--space-lg) 18px",
                fontSize: "var(--size-sm)",
                color: "var(--text-disabled)",
                textAlign: "center",
              }}
            >
              {t("palette.no_results" as any)}
            </div>
          )}

          {filteredGroups.map((group) => (
            <div key={group.label}>
              {/* Group label */}
              <div
                style={{
                  fontSize: "var(--size-xs)",
                  fontWeight: 600,
                  color: "var(--text-disabled)",
                  letterSpacing: "0.05em",
                  textTransform: "uppercase",
                  padding: "8px 18px 4px",
                }}
              >
                {group.label}
              </div>

              {/* Items */}
              {group.items.map((item) =>
                renderItem(item.icon, item.label, item.shortcut, item.comingSoon)
              )}
            </div>
          ))}

          {/* Memory results */}
          {query.trim() && memoryResults.length > 0 && (
            <div>
              <div
                style={{
                  fontSize: "var(--size-xs)",
                  fontWeight: 600,
                  color: "var(--text-disabled)",
                  letterSpacing: "0.05em",
                  textTransform: "uppercase",
                  padding: "8px 18px 4px",
                }}
              >
                {t("palette.memory" as any)}
              </div>
              {memoryResults.map((result) => {
                flatIndex++;
                const currentIdx = flatIndex;
                const isActive = currentIdx === activeIndex;
                const snippet =
                  result.content.length > 80
                    ? result.content.substring(0, 80) + "..."
                    : result.content;
                return (
                  <div
                    key={result.id}
                    onMouseEnter={() => setActiveIndex(currentIdx)}
                    onClick={() => handleSelect(flatEntries[currentIdx])}
                    style={{
                      minHeight: 40,
                      padding: "6px 18px",
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      cursor: "pointer",
                      background: isActive
                        ? "var(--bg-surface-alt)"
                        : "transparent",
                      transition: "background var(--transition-fast)",
                    }}
                  >
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 14,
                        color: "var(--text-secondary)",
                        flexShrink: 0,
                        marginTop: 2,
                      }}
                    >
                      {"\u{1F9E0}"}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: "var(--size-sm)",
                          color: "var(--text-primary)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {result.window_title || result.app_name}
                      </div>
                      <div
                        style={{
                          fontSize: "var(--size-xs)",
                          color: "var(--text-secondary)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          marginTop: 1,
                        }}
                      >
                        {result.app_name}
                        {result.app_name && snippet ? " \u2014 " : ""}
                        {snippet}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Memory loading indicator */}
          {query.trim() && memoryLoading && (
            <div
              style={{
                padding: "8px 18px",
                fontSize: "var(--size-xs)",
                color: "var(--text-disabled)",
              }}
            >
              Searching memory...
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            height: 32,
            padding: "0 18px",
            display: "flex",
            alignItems: "center",
            borderTop: "1px solid var(--border-subtle)",
            fontSize: "var(--size-xs)",
            color: "var(--text-disabled)",
          }}
        >
          {t("palette.hint" as any)}
        </div>
      </div>
    </>
  );
}
