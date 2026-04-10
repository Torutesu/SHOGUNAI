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
    '<mark style="background:var(--accent);color:var(--bg-primary)">$1</mark>',
  );
}

function CaptureList({ captures, query, onSelect, hasMore, onLoadMore, loading }: CaptureListProps) {
  const { t } = useI18n();

  if (captures.length === 0 && !loading) {
    return (
      <div
        className="flex flex-1 items-center justify-center"
        style={{ color: "var(--text-secondary)" }}
      >
        <div className="text-center">
          <p className="text-sm">
            {query ? t("search.no_results") : t("search.no_captures")}
          </p>
          <p className="mt-1 text-xs opacity-50">
            {query
              ? t("search.try_different")
              : t("search.will_start")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto">
      {captures.map((capture) => (
        <div
          key={capture.id}
          onClick={() => onSelect?.(capture)}
          className="cursor-pointer border-b px-5 py-3 transition-colors hover:opacity-80"
          style={{
            borderColor: "var(--border)",
            background: "var(--bg-primary)",
          }}
          onMouseEnter={(e) =>
            (e.currentTarget.style.background = "var(--bg-secondary)")
          }
          onMouseLeave={(e) =>
            (e.currentTarget.style.background = "var(--bg-primary)")
          }
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="text-xs font-medium"
                style={{ color: "var(--accent)" }}
              >
                {capture.app_name}
              </span>
              <span style={{ color: "var(--border)" }}>·</span>
              <span
                className="text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                {capture.window_title}
              </span>
            </div>
            <span
              className="text-xs"
              style={{ color: "var(--text-secondary)" }}
            >
              {formatTime(capture.captured_at)}
            </span>
          </div>
          <p
            className="mt-1.5 line-clamp-2 text-sm leading-relaxed"
            style={{ color: "var(--text-primary)" }}
            dangerouslySetInnerHTML={{
              __html: highlightMatch(
                capture.content.slice(0, 200),
                query,
              ),
            }}
          />
        </div>
      ))}

      {/* Load more */}
      {hasMore && (
        <div className="px-5 py-4 text-center">
          <button
            onClick={onLoadMore}
            disabled={loading}
            className="text-xs px-4 py-2 transition-opacity hover:opacity-80 disabled:opacity-50"
            style={{ border: "1px solid var(--border)", color: "var(--text-secondary)" }}
          >
            {loading ? t("common.loading") : t("search.load_more")}
          </button>
        </div>
      )}

      {loading && captures.length === 0 && (
        <div className="px-5 py-8 text-center">
          <span className="text-xs animate-pulse" style={{ color: "var(--text-secondary)" }}>
            {t("search.searching")}
          </span>
        </div>
      )}
    </div>
  );
}

export default CaptureList;
