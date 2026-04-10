import { invoke } from "@tauri-apps/api/core";
import { useState, useEffect } from "react";
import { useI18n } from "../i18n";

type Page = "chat" | "search" | "meetings" | "agents" | "settings";

interface SidebarProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
  captureCount: number;
  isCapturing: boolean;
  email?: string | null;
  onSignOut?: () => void;
}

interface RecentItem {
  id: string;
  title: string;
}

function Sidebar({
  currentPage,
  onNavigate,
  captureCount,
  isCapturing,
  email,
  onSignOut,
}: SidebarProps) {
  const { t } = useI18n();
  const [recents, setRecents] = useState<RecentItem[]>([]);
  const [showUserMenu, setShowUserMenu] = useState(false);

  useEffect(() => {
    invoke<Array<{ id: number; app_name: string; window_title: string; content: string }>>(
      "get_recent_captures",
      { limit: 5 },
    )
      .then((captures) => {
        setRecents(
          captures.map((c) => ({
            id: String(c.id),
            title:
              c.window_title ||
              c.content.slice(0, 36) + (c.content.length > 36 ? "..." : ""),
          })),
        );
      })
      .catch(() => {});
  }, [currentPage]);

  return (
    <div
      className="relative flex h-full w-60 flex-col"
      style={{ background: "var(--bg-secondary)", borderRight: "1px solid var(--border)" }}
    >
      {/* Logo — drag region */}
      <div className="px-5 pt-5 pb-3" data-tauri-drag-region>
        <h1
          className="text-base font-bold tracking-[0.2em]"
          style={{ color: "var(--accent)", fontFamily: "'Bebas Neue', sans-serif" }}
        >
          SHOGUN
        </h1>
      </div>

      {/* Primary Nav */}
      <nav className="px-2 space-y-px">
        <NavItem icon={<PlusIcon />} label={t("sidebar.new_chat")} active={currentPage === "chat"} onClick={() => onNavigate("chat")} />
        <NavItem icon={<SearchIcon />} label={t("sidebar.search")} active={currentPage === "search"} onClick={() => onNavigate("search")} shortcut="⌘K" />
        <NavItem icon={<MicIcon />} label={t("sidebar.meetings")} active={currentPage === "meetings"} onClick={() => onNavigate("meetings")} badge={t("sidebar.beta")} />
        <NavItem icon={<AgentIcon />} label={t("sidebar.agents")} active={currentPage === "agents"} onClick={() => onNavigate("agents")} />
      </nav>

      {/* Divider */}
      <div className="mx-4 my-4 h-px" style={{ background: "var(--border)" }} />

      {/* Recents */}
      <div className="px-4 flex-1 overflow-y-auto">
        <p className="text-[11px] font-medium tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>
          {t("sidebar.recents")}
        </p>
        <div className="space-y-px">
          {recents.map((item) => (
            <button
              key={item.id}
              className="w-full text-left px-2 py-1.5 text-[13px] truncate transition-colors hover:bg-white/5"
              style={{ color: "var(--text-secondary)" }}
              onClick={() => onNavigate("search")}
            >
              {item.title}
            </button>
          ))}
          {recents.length === 0 && (
            <p className="text-[11px] px-2 py-1" style={{ color: "var(--text-secondary)", opacity: 0.5 }}>
              {t("sidebar.no_recent")}
            </p>
          )}
        </div>
      </div>

      {/* Context status */}
      <div className="px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span
            className="h-[6px] w-[6px]"
            style={{ background: isCapturing ? "#4CAF50" : "var(--text-secondary)" }}
          />
          <span className="text-[12px]" style={{ color: isCapturing ? "var(--text-primary)" : "var(--text-secondary)" }}>
            {isCapturing ? t("sidebar.context_on") : t("sidebar.context_off")}
          </span>
        </div>
      </div>

      {/* User section */}
      <div
        className="border-t"
        style={{ borderColor: "var(--border)" }}
      >
        <button
          className="flex items-center gap-3 w-full px-4 py-3 text-left transition-colors hover:bg-white/5"
          onClick={() => setShowUserMenu((v) => !v)}
        >
          <div
            className="flex h-8 w-8 items-center justify-center text-sm font-bold flex-shrink-0"
            style={{ background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border)" }}
          >
            {(email || "U")[0].toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] truncate" style={{ color: "var(--text-primary)" }}>
              {email || t("sidebar.local_user")}
            </p>
            <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
              {email ? t("sidebar.pro") : t("sidebar.local")}
            </p>
          </div>
        </button>
      </div>

      {/* User dropdown menu */}
      {showUserMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
          <div
            className="absolute bottom-16 left-3 right-3 z-50 py-1"
            style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", boxShadow: "0 8px 32px rgba(0,0,0,0.5)" }}
          >
            {email && (
              <div className="px-4 py-2.5 border-b" style={{ borderColor: "var(--border)" }}>
                <p className="text-[12px] truncate" style={{ color: "var(--text-secondary)" }}>{email}</p>
              </div>
            )}
            <MenuItem icon={<SettingsIcon />} label={t("sidebar.settings")} shortcut="⌘," onClick={() => { setShowUserMenu(false); onNavigate("settings"); }} />
            <div className="mx-3 my-1 h-px" style={{ background: "var(--border)" }} />
            {onSignOut && (
              <MenuItem icon={<LogoutIcon />} label={t("sidebar.logout")} onClick={() => { setShowUserMenu(false); onSignOut(); }} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function NavItem({
  icon,
  label,
  active,
  badge,
  shortcut,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  badge?: string;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2.5 w-full px-3 py-2 text-[13px] transition-colors"
      style={{
        background: active ? "var(--bg-tertiary)" : "transparent",
        color: active ? "var(--text-primary)" : "var(--text-secondary)",
      }}
    >
      <span style={{ opacity: active ? 1 : 0.7 }}>{icon}</span>
      <span className="flex-1 text-left">{label}</span>
      {badge && (
        <span className="text-[10px] px-1.5 py-px font-medium" style={{ background: "var(--accent)", color: "var(--bg-primary)" }}>
          {badge}
        </span>
      )}
      {shortcut && (
        <span className="text-[11px]" style={{ color: "var(--text-secondary)", opacity: 0.5 }}>
          {shortcut}
        </span>
      )}
    </button>
  );
}

function MenuItem({
  icon,
  label,
  shortcut,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-3 w-full px-4 py-2.5 text-[13px] transition-colors hover:bg-white/5"
      style={{ color: "var(--text-secondary)" }}
    >
      {icon}
      <span className="flex-1 text-left">{label}</span>
      {shortcut && <span className="text-[11px]" style={{ opacity: 0.5 }}>{shortcut}</span>}
    </button>
  );
}

// Icons
function PlusIcon() {
  return (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /><path d="M12 8v8M8 12h8" /></svg>);
}
function SearchIcon() {
  return (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>);
}
function MicIcon() {
  return (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /></svg>);
}
function AgentIcon() {
  return (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="4" /><path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" /></svg>);
}
function SettingsIcon() {
  return (<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" /></svg>);
}
function LogoutIcon() {
  return (<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>);
}

export default Sidebar;
