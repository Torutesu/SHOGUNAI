import { useI18n } from "../i18n";

interface Capture {
  id: number;
  app_name: string;
  window_title: string;
  content: string;
  captured_at: string;
}

interface CaptureListProps {
  captures: Capture[];
  query: string;
  onSelect?: (capture: Capture) => void;
  hasMore?: boolean;
  onLoadMore?: () => void;
  loading?: boolean;
}

function formatTime(iso: string): string {
  const date = new Date(iso.endsWith("Z") ? iso : iso + "Z");
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function highlightMatch(text: string, query: string): string {
  if (!query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(
    new RegExp(`(${escaped})`, "gi"),
    '<mark style="background:var(--gold);color:var(--bg-base);border-radius:var(--radius-sm);padding:1px 3px">$1</mark>',
  );
}

function CaptureList({ captures, query, onSelect, hasMore, onLoadMore, loading }: CaptureListProps) {
  const { t } = useI18n();

  if (captures.length === 0 && !loading) {
    return (
      <div
        style={{
          display: "flex",
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <p style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
            {query ? t("search.no_results") : t("search.no_captures")}
          </p>
          <p
            style={{
              fontSize: "var(--size-sm)",
              color: "var(--text-secondary)",
              opacity: 0.6,
              marginTop: "var(--space-xs)",
            }}
          >
            {query ? t("search.try_different") : t("search.will_start")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflowY: "auto" }}>
      {captures.map((capture) => (
        <div
          key={capture.id}
          onClick={() => onSelect?.(capture)}
          style={{
            padding: `var(--space-sm) var(--space-md)`,
            borderBottom: "1px solid var(--border-subtle)",
            cursor: "pointer",
            transition: `background var(--transition-fast)`,
          }}
          onMouseEnter={(e) =>
            (e.currentTarget.style.background = "var(--bg-surface-alt)")
          }
          onMouseLeave={(e) =>
            (e.currentTarget.style.background = "transparent")
          }
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <span
                style={{
                  fontSize: "var(--size-xs)",
                  fontWeight: 600,
                  color: "var(--text-gold)",
                  flexShrink: 0,
                }}
              >
                {capture.app_name}
              </span>
              <span
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--text-secondary)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {capture.window_title}
              </span>
            </div>
            <span
              style={{
                fontSize: "var(--size-xs)",
                color: "var(--text-disabled)",
                flexShrink: 0,
                marginLeft: 8,
              }}
            >
              {formatTime(capture.captured_at)}
            </span>
          </div>
          <p
            style={{
              fontSize: "var(--size-sm)",
              color: "var(--text-secondary)",
              marginTop: "var(--space-xs)",
              lineHeight: 1.5,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
            dangerouslySetInnerHTML={{
              __html: highlightMatch(capture.content.slice(0, 200), query),
            }}
          />
        </div>
      ))}

      {/* Load more */}
      {hasMore && (
        <div style={{ padding: "var(--space-md)", textAlign: "center" }}>
          <button
            onClick={onLoadMore}
            disabled={loading}
            style={{
              fontSize: "var(--size-sm)",
              fontFamily: "var(--font-sans)",
              color: "var(--text-secondary)",
              background: "var(--bg-surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              padding: "var(--space-sm) var(--space-lg)",
              cursor: loading ? "default" : "pointer",
              opacity: loading ? 0.5 : 1,
              transition: `opacity var(--transition-fast)`,
            }}
          >
            {loading ? t("common.loading") : t("search.load_more")}
          </button>
        </div>
      )}

      {loading && captures.length === 0 && (
        <div style={{ padding: "var(--space-lg) var(--space-md)", textAlign: "center" }}>
          <span
            className="animate-pulse"
            style={{
              fontSize: "var(--size-sm)",
              color: "var(--text-disabled)",
            }}
          >
            {t("search.searching")}
          </span>
        </div>
      )}
    </div>
  );
}

export default CaptureList;
