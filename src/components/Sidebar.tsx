import { invoke } from "@tauri-apps/api/core";
import { useState, useEffect } from "react";
import { useI18n } from "../i18n";

export type Page = "thread" | "search" | "agents" | "memory" | "meetings" | "routines" | "settings";

interface SidebarProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
  isCapturing: boolean;
  email?: string | null;
  onSignOut?: () => void;
}

interface RecentItem {
  id: string;
  title: string;
}

function Sidebar({ currentPage, onNavigate, isCapturing, email, onSignOut }: SidebarProps) {
  const { t } = useI18n();
  const [recents, setRecents] = useState<RecentItem[]>([]);
  const [showAccountMenu, setShowAccountMenu] = useState(false);

  useEffect(() => {
    invoke<Array<{ id: number; app_name: string; window_title: string; content: string }>>(
      "get_recent_captures",
      { limit: 5 },
    )
      .then((captures) => {
        // Deduplicate by window_title and show meaningful names
        const seen = new Set<string>();
        const items: RecentItem[] = [];
        for (const c of captures) {
          const label = c.window_title
            ? `${c.app_name} — ${c.window_title.slice(0, 24)}`
            : c.app_name;
          if (!seen.has(label)) {
            seen.add(label);
            items.push({ id: String(c.id), title: label });
          }
          if (items.length >= 5) break;
        }
        setRecents(items);
      })
      .catch(() => {});
  }, [currentPage]);

  return (
    <div
      className="relative flex h-full flex-col"
      style={{
        width: 240,
        minWidth: 240,
        background: "var(--bg-base)",
        borderRight: "1px solid var(--border)",
        padding: "var(--space-md) var(--space-sm)",
      }}
    >
      {/* Header */}
      <div
        className="flex items-center gap-2 mb-4"
        style={{ height: 52, paddingLeft: "var(--space-sm)" }}
        data-tauri-drag-region
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style={{ color: "var(--gold)" }}>
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.5" />
          <line x1="12" y1="2" x2="12" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <line x1="12" y1="16" x2="12" y2="22" stroke="currentColor" strokeWidth="1.5" />
          <line x1="2" y1="12" x2="8" y2="12" stroke="currentColor" strokeWidth="1.5" />
          <line x1="16" y1="12" x2="22" y2="12" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <span style={{ fontSize: "var(--size-md)", fontWeight: 600, color: "var(--text-gold)" }}>
          SHOGUN
        </span>
      </div>

      {/* Navigation */}
      <nav className="space-y-px">
        <NavItem icon={<PlusIcon />} label={t("sidebar.new_thread")} active={currentPage === "thread"} onClick={() => onNavigate("thread")} />
        <NavItem icon={<SearchIcon />} label={t("sidebar.search")} active={currentPage === "search"} onClick={() => onNavigate("search")} shortcut="⌘K" />
        <NavItem icon={<AgentIcon />} label={t("sidebar.agents")} active={currentPage === "agents"} onClick={() => onNavigate("agents")} />
        <NavItem icon={<MemoryIcon />} label={t("sidebar.memory")} active={currentPage === "memory"} onClick={() => onNavigate("memory")} />
        <NavItem icon={<MicIcon />} label={t("sidebar.meetings")} active={currentPage === "meetings"} onClick={() => onNavigate("meetings")} />
        <NavItem icon={<RoutineIcon />} label={t("sidebar.routines")} active={currentPage === "routines"} onClick={() => onNavigate("routines")} />
      </nav>

      <div className="my-3 h-px" style={{ background: "var(--border)" }} />

      {/* Recents */}
      <div className="flex-1 overflow-y-auto px-1">
        <p style={{ fontSize: "var(--size-xs)", fontWeight: 600, color: "var(--text-disabled)", letterSpacing: "0.06em", padding: "var(--space-md) var(--space-sm) var(--space-xs)" }}>
          RECENTS
        </p>
        <div className="space-y-px">
          {recents.map((item) => (
            <button
              key={item.id}
              className="w-full text-left truncate flex items-center"
              style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", height: 28, padding: "0 var(--space-sm)", borderRadius: "var(--radius-md)", transition: "background var(--transition-fast)" }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              onClick={() => onNavigate("search")}
            >
              {item.title}
            </button>
          ))}
          {recents.length === 0 && (
            <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", padding: "var(--space-xs) var(--space-sm)", opacity: 0.6 }}>
              {t("sidebar.no_recent")}
            </p>
          )}
        </div>
      </div>

      {/* Bottom */}
      <div className="mt-auto space-y-2">
        {/* Memory badge */}
        <div className="flex items-center gap-2" style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", padding: "var(--space-sm)" }}>
          <span style={{ width: 8, height: 8, borderRadius: "var(--radius-full)", background: isCapturing ? "var(--status-active)" : "var(--text-disabled)", flexShrink: 0 }} className={isCapturing ? "animate-pulse" : ""} />
          <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>
            {isCapturing ? t("sidebar.memory_active") : t("sidebar.memory_paused")}
          </span>
        </div>

        {/* Account */}
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: "var(--space-sm)" }}>
          <button
            className="flex items-center gap-3 w-full text-left"
            style={{ padding: "var(--space-sm)", borderRadius: "var(--radius-md)", transition: "background var(--transition-fast)" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            onClick={() => setShowAccountMenu((v) => !v)}
          >
            <div className="flex items-center justify-center flex-shrink-0" style={{ width: 32, height: 32, borderRadius: "var(--radius-full)", background: "var(--gold-dim)", color: "var(--text-gold)", fontSize: "var(--size-sm)", fontWeight: 600 }}>
              {(email || "U")[0].toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate" style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)" }}>{email || t("sidebar.local_user")}</p>
              <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>{email ? "Standard" : t("sidebar.local")}</p>
            </div>
            <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)" }}>▾</span>
          </button>
        </div>
      </div>

      {/* Account menu */}
      {showAccountMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowAccountMenu(false)} />
          <div className="absolute z-50 animate-scaleIn" style={{ bottom: 72, left: "var(--space-sm)", right: "var(--space-sm)", background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)", padding: "var(--space-xs) 0" }}>
            {email && (
              <div style={{ padding: "var(--space-sm) var(--space-md)", borderBottom: "1px solid var(--border)" }}>
                <p className="truncate" style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>{email}</p>
              </div>
            )}
            <MenuItem label={t("sidebar.settings")} onClick={() => { setShowAccountMenu(false); onNavigate("settings"); }} />
            <MenuItem label={t("sidebar.upgrade")} onClick={() => { setShowAccountMenu(false); window.open("https://syogun.com/#pricing", "_blank"); }} />
            <MenuItem label={t("sidebar.mobile")} onClick={() => { setShowAccountMenu(false); window.open("https://syogun.com/mobile", "_blank"); }} />
            <div className="my-1 h-px mx-3" style={{ background: "var(--border)" }} />
            <MenuItem label={t("sidebar.feedback")} onClick={() => { setShowAccountMenu(false); window.open("https://github.com/Torutesu/SHOGUNAI/issues", "_blank"); }} />
            <MenuItem label={t("sidebar.help")} onClick={() => { setShowAccountMenu(false); window.open("https://syogun.com/help", "_blank"); }} />
            <MenuItem label={t("sidebar.changelog")} onClick={() => { setShowAccountMenu(false); window.open("https://github.com/Torutesu/SHOGUNAI/releases", "_blank"); }} />
            <div className="my-1 h-px mx-3" style={{ background: "var(--border)" }} />
            <MenuItem label={t("sidebar.referral")} accent onClick={() => setShowAccountMenu(false)} />
            {onSignOut && <MenuItem label={t("sidebar.logout")} onClick={() => { setShowAccountMenu(false); onSignOut(); }} />}
          </div>
        </>
      )}
    </div>
  );
}

function NavItem({ icon, label, active, shortcut, onClick }: { icon: React.ReactNode; label: string; active: boolean; shortcut?: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center w-full"
      style={{ height: 36, padding: "0 var(--space-sm)", borderRadius: "var(--radius-md)", gap: "var(--space-sm)", background: active ? "var(--bg-surface)" : "transparent", color: active ? "var(--text-gold)" : "var(--text-primary)", fontSize: "var(--size-sm)", fontWeight: 500, transition: "background var(--transition-fast)" }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = "var(--bg-surface-alt)"; }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = "transparent"; }}
    >
      <span style={{ opacity: active ? 1 : 0.6, color: active ? "var(--gold)" : "var(--text-secondary)" }}>{icon}</span>
      <span className="flex-1 text-left">{label}</span>
      {shortcut && <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)" }}>{shortcut}</span>}
    </button>
  );
}

function MenuItem({ label, accent, onClick }: { label: string; accent?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="w-full text-left" style={{ fontSize: "var(--size-sm)", color: accent ? "var(--text-gold)" : "var(--text-primary)", padding: "10px var(--space-md)", transition: "background var(--transition-fast)" }}
      onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >{label}</button>
  );
}

function PlusIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14" /></svg>); }
function SearchIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>); }
function AgentIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>); }
function MemoryIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2a7 7 0 0 1 7 7c0 2.38-1.19 4.47-3 5.74V17a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-2.26C6.19 13.47 5 11.38 5 9a7 7 0 0 1 7-7z" /><path d="M10 21h4" /></svg>); }
function MicIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /></svg>); }
function RoutineIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>); }

export default Sidebar;
