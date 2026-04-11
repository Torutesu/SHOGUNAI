import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";

const FILTERS = [
  "memory.filter_all",
  "memory.filter_people",
  "memory.filter_projects",
  "memory.filter_tasks",
  "memory.filter_documents",
] as const;

const FILTER_NODE_TYPES: Record<number, string | null> = {
  0: null,       // All
  1: "person",   // People
  2: "project",  // Projects
  3: "task",     // Tasks
  4: "document", // Documents
};

const PLACEHOLDER_ENTRIES = [
  {
    title: "Meeting with Design Team",
    meta: "Figma - 2 minutes ago",
    snippet:
      "Discussed new component library structure and agreed on token naming conventions. Action items assigned to Tanaka and Yamamoto.",
    nodeType: "project",
  },
  {
    title: "Slack: #engineering",
    meta: "Slack - 18 minutes ago",
    snippet:
      "Deployment pipeline discussion. CI/CD migration to GitHub Actions approved. Timeline set for next sprint.",
    nodeType: "task",
  },
  {
    title: "Project X PRD Review",
    meta: "Google Docs - 1 hour ago",
    snippet:
      "Reviewed product requirements document. Key changes to user onboarding flow and pricing tier structure noted.",
    nodeType: "document",
  },
  {
    title: "Code Review: auth-refactor",
    meta: "VS Code - 3 hours ago",
    snippet:
      "Reviewed authentication module refactor. OAuth2 PKCE flow implementation looks solid. Minor comments on error handling.",
    nodeType: "task",
  },
];

interface KnowledgeNode {
  title: string;
  meta: string;
  snippet: string;
  nodeType?: string;
}

interface KnowledgeStats {
  total: number;
  people: number;
  projects: number;
  lastCaptured: string;
}

export default function MemoryPage() {
  const { t } = useI18n();
  const [activeFilter, setActiveFilter] = useState(0);
  const [entries, setEntries] = useState<KnowledgeNode[]>(PLACEHOLDER_ENTRIES);
  const [statsData, setStatsData] = useState<KnowledgeStats>({
    total: 1247,
    people: 83,
    projects: 12,
    lastCaptured: "2m ago",
  });

  // Load real stats on mount
  useEffect(() => {
    invoke<Record<string, unknown>>("get_knowledge_stats")
      .then((data) => {
        if (data) {
          setStatsData({
            total: Number(data.total_memories ?? data.total ?? 0),
            people: Number(data.people ?? 0),
            projects: Number(data.projects ?? 0),
            lastCaptured: String(data.last_captured_at ?? "—"),
          });
        }
      })
      .catch(() => {
        // Keep placeholder stats
      });
  }, []);

  // Load entries when filter changes
  useEffect(() => {
    const nodeType = FILTER_NODE_TYPES[activeFilter];
    invoke<KnowledgeNode[]>("get_knowledge_nodes", {
      nodeType: nodeType,
      limit: 20,
    })
      .then((data) => {
        if (data && data.length > 0) {
          setEntries(data);
        } else {
          // Fallback to filtered placeholders
          if (nodeType) {
            setEntries(
              PLACEHOLDER_ENTRIES.filter((e) => e.nodeType === nodeType)
            );
          } else {
            setEntries(PLACEHOLDER_ENTRIES);
          }
        }
      })
      .catch(() => {
        // Fallback to filtered placeholders
        if (nodeType) {
          setEntries(
            PLACEHOLDER_ENTRIES.filter((e) => e.nodeType === nodeType)
          );
        } else {
          setEntries(PLACEHOLDER_ENTRIES);
        }
      });
  }, [activeFilter]);

  const handleSearchClick = () => {
    // Memory search will be connected to semantic search API
  };

  const stats = [
    { value: (statsData?.total ?? 0).toLocaleString(), label: t("memory.total") },
    { value: String(statsData?.people ?? 0), label: t("memory.people") },
    { value: String(statsData?.projects ?? 0), label: t("memory.projects") },
    { value: statsData?.lastCaptured ?? "—", label: t("memory.last_captured") },
  ];

  return (
    <div
      style={{
        padding: "var(--space-lg)",
        height: "100%",
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-lg)",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <h1
          style={{
            fontSize: "var(--size-lg)",
            fontWeight: 600,
            color: "var(--text-primary)",
          }}
        >
          {t("memory.title")}
        </h1>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-sm)",
            cursor: "pointer",
          }}
          onClick={handleSearchClick}
          title={t("common.coming_soon")}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
            {t("memory.usage")}
          </span>
        </div>
      </div>

      {/* Stats Bar */}
      <div
        style={{
          display: "flex",
          gap: "var(--space-lg)",
        }}
      >
        {stats.map((stat, i) => (
          <div key={i} style={{ flex: 1 }}>
            <div
              style={{
                fontSize: "var(--size-lg)",
                fontWeight: 600,
                color: "var(--text-gold)",
              }}
            >
              {stat.value}
            </div>
            <div
              style={{
                fontSize: "var(--size-xs)",
                color: "var(--text-secondary)",
                marginTop: 2,
              }}
            >
              {stat.label}
            </div>
          </div>
        ))}
      </div>

      {/* Filter Tabs */}
      <div
        style={{
          display: "flex",
          gap: "var(--space-md)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        {FILTERS.map((key, i) => (
          <button
            key={key}
            onClick={() => setActiveFilter(i)}
            style={{
              background: "transparent",
              border: "none",
              borderBottom: activeFilter === i ? "2px solid var(--gold)" : "2px solid transparent",
              padding: "var(--space-sm) 0",
              fontSize: "var(--size-sm)",
              color: activeFilter === i ? "var(--text-gold)" : "var(--text-secondary)",
              cursor: "pointer",
              transition: "color var(--transition-fast), border-color var(--transition-fast)",
              fontFamily: "var(--font-sans)",
            }}
          >
            {t(key)}
          </button>
        ))}
      </div>

      {/* Memory Feed Timeline */}
      <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
        {entries.length === 0 && (
          <p
            style={{
              fontSize: "var(--size-sm)",
              color: "var(--text-disabled)",
              fontStyle: "italic",
              padding: "var(--space-lg) 0",
              textAlign: "center",
            }}
          >
            No memories found for this filter.
          </p>
        )}
        {entries.map((entry, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              gap: "var(--space-md)",
              position: "relative",
            }}
          >
            {/* Timeline dot and line */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                paddingTop: 6,
              }}
            >
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "var(--radius-full)",
                  background: "var(--gold)",
                  flexShrink: 0,
                }}
              />
              {i < entries.length - 1 && (
                <div
                  style={{
                    width: 1,
                    flex: 1,
                    background: "var(--border-subtle)",
                    marginTop: 4,
                  }}
                />
              )}
            </div>

            {/* Card */}
            <div
              style={{
                flex: 1,
                background: "var(--bg-surface)",
                borderRadius: "var(--radius-md)",
                padding: "12px 16px",
                marginBottom: "var(--space-sm)",
              }}
            >
              <div
                style={{
                  fontSize: "var(--size-sm)",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                }}
              >
                {entry.title}
              </div>
              <div
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--text-secondary)",
                  marginTop: 2,
                }}
              >
                {entry.meta}
              </div>
              <div
                style={{
                  fontSize: "var(--size-sm)",
                  color: "var(--text-secondary)",
                  marginTop: "var(--space-xs)",
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                  lineHeight: 1.5,
                }}
              >
                {entry.snippet}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
