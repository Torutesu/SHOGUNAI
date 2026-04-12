import { invoke } from "@tauri-apps/api/core";
import { open as shellOpen } from "@tauri-apps/plugin-shell";
import { useState, useEffect, useRef } from "react";
import { useI18n } from "../i18n";

export type Page = "thread" | "search" | "agents" | "memory" | "meetings" | "routines" | "settings";

export interface ThreadItem {
  id: string;
  title: string;
  starred?: boolean;
}

interface SidebarProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
  isCapturing: boolean;
  email?: string | null;
  onSignOut?: () => void;
  threads?: ThreadItem[];
  activeThreadId?: string;
  onSelectThread?: (id: string) => void;
  onNewThread?: () => void;
  onDeleteThread?: (id: string) => void;
  onOpenSettings?: () => void;
  onOpenSearch?: () => void;
}

function Sidebar({ currentPage, onNavigate, isCapturing, email, onSignOut, threads = [], activeThreadId, onSelectThread, onNewThread, onDeleteThread, onOpenSettings, onOpenSearch }: SidebarProps) {
  const { t } = useI18n();
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ threadId: string; x: number; y: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);

  // Close context menu on outside click
  useEffect(() => {
    if (!contextMenu) return;
    const handler = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [contextMenu]);

  const openUrl = (url: string) => {
    shellOpen(url).catch(() => window.open(url, "_blank"));
  };
  const [showContextPanel, setShowContextPanel] = useState(false);
  const [pauseSubmenu, setPauseSubmenu] = useState(false);
  const [deleteSubmenu, setDeleteSubmenu] = useState(false);

  const handleNewThread = () => {
    if (onNewThread) {
      onNewThread();
    }
    onNavigate("thread");
  };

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
        <NavItem icon={<PlusIcon />} label={t("sidebar.new_thread")} active={false} onClick={handleNewThread} />
        <NavItem icon={<SearchIcon />} label={t("sidebar.search")} active={false} onClick={() => { if (onOpenSearch) onOpenSearch(); else onNavigate("search"); }} shortcut="⌘K" />
        <NavItem icon={<AgentIcon />} label={t("sidebar.agents")} active={currentPage === "agents"} onClick={() => onNavigate("agents")} />
        <NavItem icon={<MemoryIcon />} label={t("sidebar.memory")} active={currentPage === "memory"} onClick={() => onNavigate("memory")} />
        <NavItem icon={<MicIcon />} label={t("sidebar.meetings")} active={currentPage === "meetings"} onClick={() => onNavigate("meetings")} />
        <NavItem icon={<RoutineIcon />} label={t("sidebar.routines")} active={currentPage === "routines"} onClick={() => onNavigate("routines")} />
      </nav>

      <div className="my-3 h-px" style={{ background: "var(--border)" }} />

      {/* Favorites + Recents */}
      <div className="flex-1 overflow-y-auto px-1">
        {/* Favorites */}
        {threads.some((t) => t.starred) && (
          <>
            <p style={{ fontSize: "var(--size-xs)", fontWeight: 600, color: "var(--text-disabled)", letterSpacing: "0.06em", padding: "var(--space-md) var(--space-sm) var(--space-xs)" }}>
              FAVORITES
            </p>
            <div className="space-y-px" style={{ marginBottom: "var(--space-sm)" }}>
              {threads.filter((t) => t.starred).map((thread) => (
                <button
                  key={thread.id}
                  className="w-full text-left truncate flex items-center gap-2"
                  style={{
                    fontSize: "var(--size-sm)",
                    color: activeThreadId === thread.id ? "var(--text-gold)" : "var(--text-primary)",
                    height: 32,
                    padding: "0 var(--space-sm)",
                    borderRadius: "var(--radius-md)",
                    background: activeThreadId === thread.id ? "var(--bg-surface)" : "transparent",
                    transition: "background var(--transition-fast)",
                  }}
                  onMouseEnter={(e) => { if (activeThreadId !== thread.id) (e.currentTarget as HTMLElement).style.background = "var(--bg-surface-alt)"; }}
                  onMouseLeave={(e) => { if (activeThreadId !== thread.id) (e.currentTarget as HTMLElement).style.background = "transparent"; }}
                  onClick={() => onSelectThread?.(thread.id)}
                >
                  <span style={{ color: "var(--gold)", fontSize: 10, flexShrink: 0 }}>★</span>
                  {thread.title}
                </button>
              ))}
            </div>
          </>
        )}

        <p style={{ fontSize: "var(--size-xs)", fontWeight: 600, color: "var(--text-disabled)", letterSpacing: "0.06em", padding: "var(--space-md) var(--space-sm) var(--space-xs)" }}>
          RECENTS
        </p>
        <div className="space-y-px">
          {threads.map((thread) => (
            <button
              key={thread.id}
              className="w-full text-left truncate flex items-center gap-2"
              style={{
                fontSize: "var(--size-sm)",
                color: activeThreadId === thread.id ? "var(--text-primary)" : "var(--text-secondary)",
                height: 32,
                padding: "0 var(--space-sm)",
                borderRadius: "var(--radius-md)",
                background: activeThreadId === thread.id ? "var(--bg-surface)" : "transparent",
                transition: "background var(--transition-fast)",
              }}
              onMouseEnter={(e) => {
                if (activeThreadId !== thread.id) e.currentTarget.style.background = "var(--bg-surface-alt)";
              }}
              onMouseLeave={(e) => {
                if (activeThreadId !== thread.id) e.currentTarget.style.background = "transparent";
              }}
              onClick={() => {
                if (onSelectThread) onSelectThread(thread.id);
                onNavigate("thread");
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({ threadId: thread.id, x: e.clientX, y: e.clientY });
              }}
            >
              <span className="truncate">{thread.title}</span>
            </button>
          ))}
          {threads.length === 0 && (
            <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", padding: "var(--space-xs) var(--space-sm)", opacity: 0.6 }}>
              {t("sidebar.no_recent")}
            </p>
          )}
        </div>

        {/* Thread context menu */}
        {contextMenu && (
          <div
            ref={contextMenuRef}
            style={{
              position: "fixed",
              left: contextMenu.x,
              top: contextMenu.y,
              zIndex: 300,
              minWidth: 160,
              background: "var(--bg-surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              boxShadow: "var(--shadow-lg)",
              padding: "4px 0",
              animation: "scaleIn 100ms ease-out both",
            }}
          >
            <button
              onClick={() => {
                if (onDeleteThread) onDeleteThread(contextMenu.threadId);
                setContextMenu(null);
              }}
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "8px 14px",
                fontSize: "var(--size-sm)",
                color: "var(--status-error)",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                textAlign: "left",
                transition: "background var(--transition-fast)",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
              Delete chat
            </button>
          </div>
        )}
      </div>

      {/* Bottom */}
      <div className="mt-auto space-y-2">
        {/* Context enabled — simple row (Littlebird style) */}
        <button
          className="flex items-center gap-2 w-full text-left"
          style={{
            background: "transparent",
            border: "none",
            padding: "var(--space-sm)",
            cursor: "pointer",
            transition: "opacity var(--transition-fast)",
          }}
          onClick={() => setShowContextPanel((v) => !v)}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "var(--radius-full)",
              background: isCapturing ? "var(--status-active)" : "var(--text-disabled)",
              flexShrink: 0,
            }}
            className={isCapturing ? "animate-pulse" : ""}
          />
          <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
            {isCapturing ? t("sidebar.context_on") : t("sidebar.context_off")}
          </span>
        </button>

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
            <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)" }}>&#9662;</span>
          </button>
        </div>
      </div>

      {/* Context Awareness panel */}
      {showContextPanel && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => { setShowContextPanel(false); setPauseSubmenu(false); setDeleteSubmenu(false); }} />
          <div className="absolute z-50 animate-scaleIn" style={{ bottom: 56, left: "var(--space-sm)", right: "var(--space-sm)", background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)", padding: "var(--space-md)" }}>
            {/* Title + description */}
            <div style={{ marginBottom: "var(--space-sm)" }}>
              <p style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>Context Awareness</p>
              <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", lineHeight: 1.4 }}>
                SHOGUN remembers your work across apps, no integrations needed.{" "}
                <a href="https://syogun.com/help/context" target="_blank" rel="noopener noreferrer" style={{ color: "var(--text-gold)", textDecoration: "underline" }}>Learn more</a>
              </p>
            </div>

            <div className="h-px" style={{ background: "var(--border)", margin: "var(--space-sm) 0" }} />

            {/* Pause Context Awareness */}
            <div>
              <button
                className="flex items-center justify-between w-full text-left"
                style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)", padding: "var(--space-xs) 0", transition: "opacity var(--transition-fast)" }}
                onClick={() => { setPauseSubmenu((v) => !v); setDeleteSubmenu(false); }}
              >
                <span>{t("settings.pause_context")}</span>
                <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", transform: pauseSubmenu ? "rotate(90deg)" : "none", transition: "transform var(--transition-fast)" }}>&#8250;</span>
              </button>
              {pauseSubmenu && (
                <div style={{ paddingLeft: "var(--space-sm)", paddingTop: 4 }} className="space-y-px">
                  {["5 minutes", "15 minutes", "30 minutes", "An hour", "Until next launch"].map((opt) => (
                    <button
                      key={opt}
                      className="w-full text-left"
                      style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", padding: "4px var(--space-xs)", borderRadius: "var(--radius-md)", transition: "background var(--transition-fast)" }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                      onClick={() => { invoke("toggle_capture").catch(() => {}); setShowContextPanel(false); setPauseSubmenu(false); }}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Delete Data */}
            <div>
              <button
                className="flex items-center justify-between w-full text-left"
                style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)", padding: "var(--space-xs) 0", transition: "opacity var(--transition-fast)" }}
                onClick={() => { setDeleteSubmenu((v) => !v); setPauseSubmenu(false); }}
              >
                <span>{t("settings.delete_data")}</span>
                <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", transform: deleteSubmenu ? "rotate(90deg)" : "none", transition: "transform var(--transition-fast)" }}>&#8250;</span>
              </button>
              {deleteSubmenu && (
                <div style={{ paddingLeft: "var(--space-sm)", paddingTop: 4 }} className="space-y-px">
                  {["Last 5 minutes", "Last 15 minutes", "Custom..."].map((opt) => (
                    <button
                      key={opt}
                      className="w-full text-left"
                      style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", padding: "4px var(--space-xs)", borderRadius: "var(--radius-md)", transition: "background var(--transition-fast)" }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                      onClick={() => { setShowContextPanel(false); setDeleteSubmenu(false); }}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="h-px" style={{ background: "var(--border)", margin: "var(--space-sm) 0" }} />

            {/* Exclude apps */}
            <div className="flex items-center justify-between" style={{ padding: "var(--space-xs) 0" }}>
              <span style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", flex: 1 }}>
                {t("settings.exclude_apps")} SHOGUN can access context from
              </span>
              <button
                style={{ fontSize: "var(--size-xs)", color: "var(--text-primary)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", padding: "2px 8px", marginLeft: 8, flexShrink: 0, transition: "background var(--transition-fast)" }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                onClick={() => { setShowContextPanel(false); onNavigate("settings"); }}
              >
                {t("settings.manage")}
              </button>
            </div>

            <div className="h-px" style={{ background: "var(--border)", margin: "var(--space-sm) 0" }} />

            {/* Context enabled toggle */}
            <div className="flex items-center justify-between" style={{ padding: "var(--space-xs) 0" }}>
              <div className="flex items-center gap-2">
                <span style={{ width: 8, height: 8, borderRadius: "var(--radius-full)", background: isCapturing ? "var(--status-active)" : "var(--text-disabled)", flexShrink: 0 }} />
                <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>
                  {isCapturing ? "Context enabled" : "Context paused"}
                </span>
              </div>
              <button
                onClick={() => { invoke("toggle_capture").catch(() => {}); }}
                style={{
                  width: 36, height: 20, borderRadius: 10, padding: 2,
                  background: isCapturing ? "var(--status-active)" : "var(--text-disabled)",
                  border: "none", cursor: "pointer", position: "relative", transition: "background var(--transition-fast)",
                }}
              >
                <span style={{
                  display: "block", width: 16, height: 16, borderRadius: "var(--radius-full)",
                  background: "#fff",
                  transform: isCapturing ? "translateX(16px)" : "translateX(0)",
                  transition: "transform var(--transition-fast)",
                }} />
              </button>
            </div>
          </div>
        </>
      )}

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
            <MenuItem label={t("sidebar.settings")} onClick={() => { setShowAccountMenu(false); if (onOpenSettings) onOpenSettings(); else onNavigate("settings"); }} />
            <MenuItem label={t("sidebar.upgrade")} onClick={() => { setShowAccountMenu(false); openUrl("https://syogun.com/#pricing"); }} />
            <MenuItem label={t("sidebar.mobile")} onClick={() => { setShowAccountMenu(false); openUrl("https://syogun.com/mobile"); }} />
            <div className="my-1 h-px mx-3" style={{ background: "var(--border)" }} />
            <MenuItem label={t("sidebar.feedback")} onClick={() => { setShowAccountMenu(false); openUrl("https://github.com/Torutesu/SHOGUNAI/issues"); }} />
            <MenuItem label={t("sidebar.help")} onClick={() => { setShowAccountMenu(false); openUrl("https://syogun.com/help"); }} />
            <MenuItem label={t("sidebar.changelog")} onClick={() => { setShowAccountMenu(false); openUrl("https://github.com/Torutesu/SHOGUNAI/releases"); }} />
            <div className="my-1 h-px mx-3" style={{ background: "var(--border)" }} />
            <MenuItem label={t("sidebar.referral")} accent onClick={() => { setShowAccountMenu(false); openUrl("https://syogun.com/referral"); }} />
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
