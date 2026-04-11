import { useState, useRef, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open as shellOpen } from "@tauri-apps/plugin-shell";
import { useI18n } from "../i18n";

export interface Message {
  role: "user" | "assistant";
  content: string;
}

interface ChatSettings {
  apiKey: string;
  provider: "anthropic" | "openai" | "google";
}

interface HomePageProps {
  messages: Message[];
  onMessagesChange: (messages: Message[]) => void;
  threadTitle: string;
  onTitleChange?: (title: string) => void;
  onOpenSettings?: () => void;
  onOpenSettingsSection?: (section: string) => void;
}

// ── Icon components ──

const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const SettingsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="4" y1="8" x2="20" y2="8" />
    <line x1="4" y1="16" x2="20" y2="16" />
    <circle cx="9" cy="8" r="2.5" fill="currentColor" />
    <circle cx="15" cy="16" r="2.5" fill="currentColor" />
  </svg>
);

const TelescopeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 21l6-5 6 5" />
    <path d="M12 16V9" />
    <path d="M2.5 10.5L9 7l2.5 5-6.5 3.5z" />
    <path d="M9 7l4-2.5 2.5 5L11.5 12" />
    <path d="M13 4.5l4-2 2.5 5-4 2" />
  </svg>
);

const MicIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
    <line x1="12" y1="19" x2="12" y2="23" />
    <line x1="8" y1="23" x2="16" y2="23" />
  </svg>
);

const ArrowUpIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="19" x2="12" y2="5" />
    <polyline points="5 12 12 5 19 12" />
  </svg>
);

const CopyIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const ThumbUpIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
  </svg>
);

const ThumbDownIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17" />
  </svg>
);

// ── Toolbar icon button ──

function ToolbarIconButton({
  children,
  onClick,
  title,
  bordered = false,
  style,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  title?: string;
  bordered?: boolean;
  style?: React.CSSProperties;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        background: "transparent",
        border: bordered ? "1px solid var(--border)" : "none",
        borderRadius: "var(--radius-md)",
        width: 28,
        height: 28,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "var(--text-secondary)",
        cursor: "pointer",
        padding: 0,
        flexShrink: 0,
        transition: "color var(--transition-fast)",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

// ── App icon squares for connect row ──

function AppIconSquare({ color }: { color: string }) {
  return (
    <div
      style={{
        width: 18,
        height: 18,
        borderRadius: 4,
        background: color,
        flexShrink: 0,
      }}
    />
  );
}

// ── Attach menu item ──

function AttachMenuItem({
  icon,
  label,
  onClick,
  disabled = false,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        width: "100%",
        padding: "10px 16px",
        background: "transparent",
        border: "none",
        color: disabled ? "var(--text-disabled)" : "var(--text-primary)",
        fontSize: "var(--size-sm)",
        cursor: disabled ? "default" : "pointer",
        textAlign: "left",
        fontFamily: "var(--font-sans)",
        transition: "background var(--transition-fast)",
        opacity: disabled ? 0.5 : 1,
      }}
      onMouseEnter={(e) => {
        if (!disabled) e.currentTarget.style.background = "var(--bg-surface-alt)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "transparent";
      }}
    >
      <span style={{ width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: "var(--text-secondary)" }}>{icon}</span>
      <span>{label}</span>
    </button>
  );
}

// SVG icons for attach menu
const AttachIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg>;
const ImageIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>;
const GearIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>;
const MailIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>;
const CalendarIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>;

// ── SVG icons for connect modals ──

const GmailSvgIcon = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
    <path d="M2 6a2 2 0 012-2h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" fill="#EA4335" opacity="0.15" />
    <path d="M2 6l10 7 10-7" stroke="#EA4335" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="2" y="4" width="20" height="16" rx="2" stroke="#EA4335" strokeWidth="1.8" fill="none" />
  </svg>
);

const CalendarSvgIcon = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="4" width="18" height="18" rx="2" stroke="#4285F4" strokeWidth="1.8" />
    <line x1="3" y1="10" x2="21" y2="10" stroke="#4285F4" strokeWidth="1.8" />
    <line x1="8" y1="2" x2="8" y2="6" stroke="#4285F4" strokeWidth="1.8" strokeLinecap="round" />
    <line x1="16" y1="2" x2="16" y2="6" stroke="#4285F4" strokeWidth="1.8" strokeLinecap="round" />
    <text x="12" y="18" textAnchor="middle" fill="#4285F4" fontSize="8" fontWeight="700" fontFamily="var(--font-sans)">31</text>
  </svg>
);

const KamonLogo = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" style={{ color: "var(--gold)" }}>
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.5" />
    <line x1="12" y1="2" x2="12" y2="8" stroke="currentColor" strokeWidth="1.5" />
    <line x1="12" y1="16" x2="12" y2="22" stroke="currentColor" strokeWidth="1.5" />
    <line x1="2" y1="12" x2="8" y2="12" stroke="currentColor" strokeWidth="1.5" />
    <line x1="16" y1="12" x2="22" y2="12" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

const ExternalLinkIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
    <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </svg>
);

const ShieldIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

// ── Modal backdrop ──

function ModalBackdrop({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <div
      onClick={onClick}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 200,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        animation: "fadeIn 150ms ease-out both",
      }}
    >
      <div onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

// ── Input card ──

function InputCard({
  inputValue,
  setInputValue,
  inputFocused,
  setInputFocused,
  onKeyDown,
  onSend,
  loading,
  onStop,
  deepResearch,
  setDeepResearch,
  isRecording,
  onStartVoice,
  onStopVoice,
  onOpenSettings,
  onOpenSettingsSection,
  onAttach,
  onShowImageModal,
  onShowConnectModal,
  inputRef,
  t,
}: {
  inputValue: string;
  setInputValue: (v: string) => void;
  inputFocused: boolean;
  setInputFocused: (v: boolean) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  loading: boolean;
  onStop: () => void;
  deepResearch: boolean;
  setDeepResearch: (v: boolean) => void;
  isRecording: boolean;
  onStartVoice: () => void;
  onStopVoice: () => void;
  onOpenSettings?: () => void;
  onOpenSettingsSection?: (section: string) => void;
  onAttach: () => void;
  onShowImageModal: () => void;
  onShowConnectModal: (service: "gmail" | "calendar") => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  t: (key: any) => string;
}) {
  const isEmpty = !inputValue.trim();
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const attachMenuRef = useRef<HTMLDivElement>(null);

  // Close attach menu on outside click
  useEffect(() => {
    if (!attachMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [attachMenuOpen]);

  return (
    <div
      style={{
        width: "100%",
        maxWidth: 620,
        background: "var(--bg-surface)",
        border: `1px solid ${inputFocused ? "var(--gold)" : "var(--border)"}`,
        borderRadius: "var(--radius-lg)",
        overflow: "visible",
        boxShadow: inputFocused
          ? "0 0 0 2px rgba(201, 168, 76, 0.15), 0 0 24px rgba(201, 168, 76, 0.08)"
          : "none",
        transition: "border-color var(--transition-fast), box-shadow var(--transition-fast)",
        position: "relative",
      }}
    >
      {/* Textarea */}
      <textarea
        ref={inputRef}
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onFocus={() => setInputFocused(true)}
        onBlur={() => setInputFocused(false)}
        onKeyDown={onKeyDown}
        placeholder={t("chat.placeholder")}
        rows={1}
        style={{
          width: "100%",
          background: "transparent",
          border: "none",
          padding: "14px 18px",
          color: "var(--text-primary)",
          fontSize: "var(--size-base)",
          fontFamily: "var(--font-sans)",
          resize: "none",
          outline: "none",
          lineHeight: 1.5,
        }}
      />

      {/* Recording indicator */}
      {isRecording && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "0 18px 8px",
            fontSize: "var(--size-xs)",
            color: "var(--status-error)",
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "var(--status-error)",
              animation: "pulse 1.2s ease-in-out infinite",
            }}
          />
          Recording...
        </div>
      )}

      {/* Toolbar row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          borderTop: "1px solid var(--border-subtle)",
          padding: "6px 10px",
          gap: 6,
        }}
      >
        {/* + Attach menu */}
        <div ref={attachMenuRef} style={{ position: "relative" }}>
          <ToolbarIconButton
            bordered
            title="Attach"
            onClick={() => setAttachMenuOpen(!attachMenuOpen)}
          >
            <PlusIcon />
          </ToolbarIconButton>

          {attachMenuOpen && (
            <div
              style={{
                position: "absolute",
                bottom: "100%",
                left: 0,
                marginBottom: 4,
                width: 240,
                background: "var(--bg-surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-lg)",
                boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
                padding: "4px 0",
                zIndex: 100,
              }}
            >
              <AttachMenuItem
                icon={<AttachIcon />}
                label="Attach file"
                onClick={() => {
                  setAttachMenuOpen(false);
                  onAttach();
                }}
              />
              <AttachMenuItem
                icon={<ImageIcon />}
                label="Create Image"
                onClick={() => {
                  setAttachMenuOpen(false);
                  onShowImageModal();
                }}
              />
              <AttachMenuItem
                icon={<GearIcon />}
                label="Manage integrations"
                onClick={() => {
                  setAttachMenuOpen(false);
                  onOpenSettingsSection?.("integrations") ?? onOpenSettings?.();
                }}
              />
              <AttachMenuItem
                icon={<MailIcon />}
                label="Connect Gmail"
                onClick={() => {
                  setAttachMenuOpen(false);
                  onShowConnectModal("gmail");
                }}
              />
              <AttachMenuItem
                icon={<CalendarIcon />}
                label="Connect Google Calendar"
                onClick={() => {
                  setAttachMenuOpen(false);
                  onShowConnectModal("calendar");
                }}
              />
            </div>
          )}
        </div>

        {/* Settings — opens dropdown menu like Littlebird */}
        <div style={{ position: "relative" }}>
          <ToolbarIconButton title="Settings" onClick={() => setShowSettingsMenu((v: boolean) => !v)}>
            <SettingsIcon />
          </ToolbarIconButton>
          {showSettingsMenu && (
            <>
              <div style={{ position: "fixed", inset: 0, zIndex: 98 }} onClick={() => setShowSettingsMenu(false)} />
              <div style={{
                position: "absolute", bottom: 40, left: 0, zIndex: 99,
                width: 260, background: "var(--bg-surface)", border: "1px solid var(--border)",
                borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)", padding: "4px 0",
              }}>
                <AttachMenuItem icon={<ImageIcon />} label="Create Image" onClick={() => { setShowSettingsMenu(false); onShowImageModal(); }} />
                <AttachMenuItem icon={<GearIcon />} label="Manage integrations" onClick={() => { setShowSettingsMenu(false); onOpenSettingsSection?.("integrations") ?? onOpenSettings?.(); }} />
                <AttachMenuItem icon={<MailIcon />} label="Connect Gmail" onClick={() => { setShowSettingsMenu(false); onShowConnectModal("gmail"); }} />
                <AttachMenuItem icon={<CalendarIcon />} label="Connect Google Calendar" onClick={() => { setShowSettingsMenu(false); onShowConnectModal("calendar"); }} />
              </div>
            </>
          )}
        </div>

        {/* Deep Research toggle */}
        <ToolbarIconButton
          title="Deep Research — thorough analysis using your full Work Memory"
          onClick={() => setDeepResearch(!deepResearch)}
          style={{
            color: deepResearch ? "var(--gold)" : "var(--text-secondary)",
            border: deepResearch ? "1px solid var(--gold)" : "none",
            borderRadius: "var(--radius-md)",
          }}
        >
          <TelescopeIcon />
        </ToolbarIconButton>

        {/* Spacer */}
        <div style={{ flex: 1 }} />

        {/* Mic button */}
        <ToolbarIconButton
          title={isRecording ? "Stop recording" : "Voice input"}
          onClick={isRecording ? onStopVoice : onStartVoice}
          style={{
            color: isRecording ? "#fff" : "var(--text-secondary)",
            background: isRecording ? "var(--status-error)" : "transparent",
            borderRadius: isRecording ? "50%" : "var(--radius-md)",
            animation: isRecording ? "pulse 1.2s ease-in-out infinite" : "none",
          }}
        >
          <MicIcon />
        </ToolbarIconButton>

        {/* Send / Stop button (unified) */}
        <button
          onClick={loading ? onStop : onSend}
          title={loading ? "Stop" : "Send"}
          className="btn-press"
          style={{
            background: loading ? "var(--text-secondary)" : "var(--gold)",
            border: "none",
            borderRadius: "var(--radius-full)",
            width: 28,
            height: 28,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: loading || !isEmpty ? "pointer" : "default",
            color: "#0A0A0A",
            opacity: !loading && isEmpty ? 0.3 : 1,
            padding: 0,
            flexShrink: 0,
            transition: "transform 100ms ease-out, opacity var(--transition-fast), box-shadow var(--transition-fast)",
            boxShadow: !loading && !isEmpty ? "0 0 12px rgba(201, 168, 76, 0.25)" : "none",
          }}
        >
          {loading ? (
            <svg width="10" height="10" viewBox="0 0 10 10"><rect width="10" height="10" rx="1" fill="currentColor" /></svg>
          ) : (
            <ArrowUpIcon />
          )}
        </button>
      </div>

      {/* Pulse animation */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>

    </div>
  );
}

// ── Main component ──

export default function HomePage({
  messages,
  onMessagesChange,
  threadTitle,
  onTitleChange,
  onOpenSettings,
  onOpenSettingsSection,
}: HomePageProps) {
  const { t, locale } = useI18n();
  const [inputValue, setInputValue] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [deepResearch, setDeepResearch] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const streamingRef = useRef("");
  const [chatSettings, setChatSettings] = useState<ChatSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Image generation modal state
  const [showImageModal, setShowImageModal] = useState(false);
  const [imagePrompt, setImagePrompt] = useState("");
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);

  // Chat library modal state
  const [chatLibOpen, setChatLibOpen] = useState(false);
  const [chatLibCat, setChatLibCat] = useState("All");

  // Connect modal state
  const [connectModal, setConnectModal] = useState<null | "gmail" | "calendar">(null);
  const [connectLoading, setConnectLoading] = useState(false);
  const [connectDismissed, setConnectDismissed] = useState(() => {
    try {
      return localStorage.getItem("shogun_connect_dismissed") === "true";
    } catch {
      return false;
    }
  });
  const [isStarred, setIsStarred] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareMode, setShareMode] = useState<"private" | "public">("private");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const suggestions = [
    "Refine SHOGUN's pricing and architecture",
    "Summarize my key meetings this week",
    "Suggest a wind-down ritual for today",
  ];

  // Voice input
  const startVoiceInput = async () => {
    try {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognition) { console.log("Speech recognition not supported"); return; }
      const recognition = new SpeechRecognition();
      recognition.lang = locale === "ja" ? "ja-JP" : "en-US";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onresult = (event: any) => {
        const text = event.results[0][0].transcript;
        setInputValue((prev) => prev + text);
      };
      recognition.onerror = () => setIsRecording(false);
      recognition.onend = () => setIsRecording(false);
      setIsRecording(true);
      recognition.start();
      recognitionRef.current = recognition;
    } catch { console.error("Voice input failed"); }
  };

  const stopVoiceInput = () => {
    recognitionRef.current?.stop();
    setIsRecording(false);
  };

  const handleAttach = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      // File selected — future: handle file upload/attachment
      console.log("File selected:", files[0].name);
    }
    // Reset input so same file can be selected again
    e.target.value = "";
  };

  // Image generation handler
  const handleGenerateImage = async () => {
    if (!imagePrompt.trim()) return;

    // Find an OpenAI key
    let apiKey = "";
    if (chatSettings?.provider === "openai") {
      apiKey = chatSettings.apiKey;
    } else {
      // Try to find an OpenAI key from settings
      try {
        const settings = await invoke<{ api_keys: Array<{ provider: string; key: string; enabled: boolean }> }>("get_settings");
        const openaiKey = settings.api_keys.find((k) => k.provider === "openai" && k.key);
        if (openaiKey) apiKey = openaiKey.key;
      } catch {}
    }

    if (!apiKey) {
      // No API key available
      return;
    }

    setImageLoading(true);
    setGeneratedImageUrl(null);

    try {
      const resp = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: "dall-e-3", prompt: imagePrompt, n: 1, size: "1024x1024" }),
      });

      if (!resp.ok) {
        const err = await resp.json();
        throw new Error(err.error?.message || `API error: ${resp.status}`);
      }

      const data = await resp.json();
      const url = data.data?.[0]?.url;
      if (url) {
        setGeneratedImageUrl(url);
      }
    } catch (e) {
      console.error("Image generation failed:", e);
      setError(e instanceof Error ? e.message : "Image generation failed");
    } finally {
      setImageLoading(false);
    }
  };

  const handleDownloadImage = async () => {
    if (!generatedImageUrl) return;
    try {
      const resp = await fetch(generatedImageUrl);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `shogun-image-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Fallback: open in new tab
      window.open(generatedImageUrl, "_blank");
    }
  };

  // Connect modal handler
  const handleConnect = async (service: "gmail" | "calendar") => {
    setConnectLoading(true);
    try {
      // Try backend API first
      const apiUrl = ""; // Would be configured
      const serviceId = service === "gmail" ? "gmail" : "google-calendar";

      if (apiUrl) {
        const resp = await fetch(`${apiUrl}/auth/service/${serviceId}/url`, {
          headers: { Authorization: `Bearer ${""}` },
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data.url) {
            await shellOpen(data.url);
            setConnectModal(null);
            return;
          }
        }
      }

      // Fallback: open Google OAuth directly
      const scopes = service === "gmail"
        ? "https://www.googleapis.com/auth/gmail.readonly"
        : "https://www.googleapis.com/auth/calendar.readonly";
      const oauthUrl = `https://accounts.google.com/o/oauth2/v2/auth?scope=${encodeURIComponent(scopes)}&response_type=code&client_id=YOUR_CLIENT_ID&redirect_uri=${encodeURIComponent("http://localhost:3000/auth/callback")}`;

      try {
        await shellOpen(oauthUrl);
      } catch {
        window.open(oauthUrl, "_blank");
      }
      setConnectModal(null);
    } catch (e) {
      console.error("Connect failed:", e);
    } finally {
      setConnectLoading(false);
    }
  };

  // Load API key settings
  // Load API keys — priority: last selected > anthropic > openai > google
  const loadApiKey = useCallback(() => {
    const preferredProvider = localStorage.getItem("shogun_preferred_provider");
    const providerPriority = preferredProvider
      ? [preferredProvider, "anthropic", "openai", "google"].filter((v, i, a) => a.indexOf(v) === i)
      : ["anthropic", "openai", "google"];

    invoke<{
      api_keys: Array<{ provider: string; key: string; enabled: boolean }>;
    }>("get_settings")
      .then((settings) => {
        // Try Tauri settings first (keys from Keychain)
        for (const p of providerPriority) {
          const k = settings.api_keys.find((x) => x.provider === p && x.enabled && x.key);
          if (k) {
            setChatSettings({ apiKey: k.key, provider: p as "anthropic" | "openai" | "google" });
            return;
          }
        }
        // Fallback: try localStorage for any provider
        for (const p of providerPriority) {
          const lsKey = localStorage.getItem(`shogun_apikey_${p}`);
          if (lsKey) {
            setChatSettings({ apiKey: lsKey, provider: p as "anthropic" | "openai" | "google" });
            return;
          }
        }
      })
      .catch(() => {
        // Tauri not available — use localStorage only
        for (const p of providerPriority) {
          const lsKey = localStorage.getItem(`shogun_apikey_${p}`);
          if (lsKey) {
            setChatSettings({ apiKey: lsKey, provider: p as "anthropic" | "openai" | "google" });
            return;
          }
        }
      });
  }, []);

  useEffect(() => {
    loadApiKey();
    // Also reload when window gets focus (after Settings modal closes)
    const onFocus = () => loadApiKey();
    window.addEventListener("focus", onFocus);
    // Poll every 5s to pick up key changes from Settings
    const interval = setInterval(loadApiKey, 30000);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(interval);
    };
  }, [loadApiKey]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  // Web search for Deep Research
  const webSearch = useCallback(async (query: string): Promise<string> => {
    try {
      // Use Google Custom Search API if available, otherwise use a proxy
      const googleApiKey = chatSettings?.provider === "google" ? chatSettings.apiKey : null;

      if (googleApiKey) {
        // Use Gemini's grounding — already handled in the API call
        // For non-Gemini providers, do a separate search
        return "";
      }

      // Fallback: Use DuckDuckGo instant answer API (no key needed, CORS-friendly via proxy)
      // Or construct search context from the query itself
      const searchResp = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`
      ).catch(() => null);

      if (searchResp?.ok) {
        const data = await searchResp.json();
        let searchContext = "";
        if (data.Abstract) {
          searchContext += `**${data.Heading}**: ${data.Abstract}\n(Source: ${data.AbstractSource})\n\n`;
        }
        if (data.RelatedTopics?.length) {
          searchContext += "**Related information:**\n";
          for (const topic of data.RelatedTopics.slice(0, 5)) {
            if (topic.Text) {
              searchContext += `- ${topic.Text}\n`;
            }
          }
        }
        return searchContext;
      }
      return "";
    } catch {
      return "";
    }
  }, [chatSettings]);

  const getContext = useCallback(async (userMessage?: string): Promise<string> => {
    try {
      // Optimized: fetch fewer captures, shorter snippets for normal mode
      const limit = deepResearch ? 20 : 10;
      const contentLen = deepResearch ? 300 : 150;

      // If user asked a specific question, try search first for relevance
      let captures: Array<{ app_name: string; window_title: string; content: string; captured_at: string }> = [];

      if (userMessage && userMessage.length > 5) {
        // Search for relevant captures first (cheaper than sending everything)
        try {
          const searchResults = await invoke<typeof captures>("search_captures", {
            query: userMessage.slice(0, 50),
            limit: Math.min(limit, 5),
          });
          if (searchResults.length > 0) captures = searchResults;
        } catch { /* fallback below */ }
      }

      // Fill remaining slots with recent captures (avoid duplicates)
      if (captures.length < limit) {
        try {
          const recent = await invoke<typeof captures>("get_recent_captures", {
            limit: limit - captures.length,
          });
          const existingIds = new Set(captures.map((c) => c.content.slice(0, 50)));
          for (const r of recent) {
            if (!existingIds.has(r.content.slice(0, 50))) {
              captures.push(r);
            }
          }
        } catch { /* use what we have */ }
      }

      // Deduplicate and compress: group by app, remove near-duplicates
      const seen = new Set<string>();
      const unique = captures.filter((c) => {
        const key = c.app_name + c.window_title;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      // Build compact context (no timestamps, no markdown headers)
      let result = unique
        .map((c) => `${c.app_name} - ${c.window_title}: ${c.content.slice(0, contentLen)}`)
        .join("\n\n");

      // Deep Research: add web search results
      if (deepResearch && userMessage) {
        const webResults = await webSearch(userMessage);
        if (webResults) {
          result += "\n\nAdditional information:\n" + webResults;
        }
      }

      return result;
    } catch {
      return "";
    }
  }, []);

  const generateTitle = (text: string): string => {
    const trimmed = text.trim().replace(/\n/g, " ");
    if (trimmed.length <= 50) return trimmed;
    return trimmed.slice(0, 47) + "...";
  };

  const sendMessage = async (text: string) => {
    if (!text.trim() || loading) return;
    setError(null);

    const userMsg: Message = { role: "user", content: text };
    const newMessages = [...messages, userMsg];
    onMessagesChange(newMessages);
    setInputValue("");
    setLoading(true);
    setStreamingContent("");
    streamingRef.current = "";

    if (messages.length === 0 && onTitleChange) {
      onTitleChange(generateTitle(text));
    }

    try {
      const context = await getContext(text);
      const rawResponse = await callLLMStreaming(text, context, messages);
      const response = cleanResponse(rawResponse);
      const finalMessages = [
        ...newMessages,
        { role: "assistant" as const, content: response },
      ];
      onMessagesChange(finalMessages);
      setStreamingContent("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // Don't show abort errors (user pressed stop)
      if (msg.includes("abort") || msg.includes("Abort")) {
        // Keep partial response as-is — don't add incomplete message
        // The streaming content was already visible, just clear loading state
        if (streamingRef.current) {
          const cleaned = cleanResponse(streamingRef.current);
          onMessagesChange([
            ...newMessages,
            { role: "assistant" as const, content: cleaned },
          ]);
        }
        setStreamingContent("");
        streamingRef.current = "";
      } else {
        // Show error subtly in the error bar, not as a message
        setError(msg);
        console.error("[SHOGUN] LLM error:", msg);
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  };

  const callLLMStreaming = async (
    userMessage: string,
    context: string,
    history: Message[],
  ): Promise<string> => {
    if (!chatSettings) {
      throw new Error(
        "No API key configured. Go to Settings to add your key.",
      );
    }

    const deepResearchBlock = deepResearch
      ? `\n[Deep Research Mode]
This is a thorough research request. Your response should be significantly longer and more detailed than a normal answer.

What makes this different from a normal response:
- Write 800-2000 words minimum. Cover the topic exhaustively.
- Include background context, current state, and future implications.
- If web search results are provided below, weave that information into your analysis naturally.
- Break your response into clear sections using plain text section titles (no # symbols).
- Provide specific data points, comparisons, and analysis.
- End with actionable recommendations numbered 1, 2, 3.
- Cross-reference what you know from the user's screen activity with any external information.

This should feel like reading a well-researched briefing document, not a chat reply.
\n`
      : "";

    const systemPrompt = `You are SHOGUNAI, a work assistant with screen context access. Act as a knowledgeable colleague.

Rules: No # ## headings. No ** bold. No emoji. Plain text only. Use - for lists. Match user's language. Never mention AI, timestamps, or technical details. Be direct and actionable.
${deepResearchBlock}
Context:
${context}`;


    abortRef.current = new AbortController();

    if (chatSettings.provider === "anthropic") {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": chatSettings.apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: deepResearch ? 4096 : 2048,
          stream: true,
          system: systemPrompt,
          messages: [
            ...history.map((m) => ({ role: m.role, content: m.content })),
            { role: "user", content: userMessage },
          ],
        }),
        signal: abortRef.current.signal,
      });

      if (!resp.ok) {
        const err = await resp.json();
        throw new Error(err.error?.message || `API error: ${resp.status}`);
      }

      return streamAnthropicResponse(resp);
    } else if (chatSettings.provider === "google") {
      // Gemini API
      const geminiContents = [];
      // Add history (Gemini requires alternating user/model, starting with user)
      for (const m of history) {
        geminiContents.push({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        });
      }
      geminiContents.push({ role: "user", parts: [{ text: userMessage }] });

      const requestBody: Record<string, unknown> = {
        contents: geminiContents,
        generationConfig: { maxOutputTokens: deepResearch ? 4096 : 2048 },
      };
      if (systemPrompt) {
        requestBody.systemInstruction = { parts: [{ text: systemPrompt }] };
      }
      // Enable Google Search grounding for Deep Research
      if (deepResearch) {
        requestBody.tools = [{ googleSearch: {} }];
      }

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${chatSettings.apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
          signal: abortRef.current.signal,
        },
      );

      if (!resp.ok) {
        const errText = await resp.text().catch(() => "");
        let errMsg = `Gemini API error: ${resp.status}`;
        try {
          const errJson = JSON.parse(errText);
          errMsg = errJson?.error?.message || errMsg;
        } catch { /* use default */ }
        throw new Error(errMsg);
      }

      const data = await resp.json();
      const text = (data as any)?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        const blockReason = (data as any)?.candidates?.[0]?.finishReason;
        throw new Error(`Gemini returned no text. Finish reason: ${blockReason || "unknown"}`);
      }
      setStreamingContent(text);
      streamingRef.current = text;
      return text;
    } else {
      // OpenAI
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${chatSettings.apiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o",
          max_tokens: deepResearch ? 4096 : 2048,
          stream: true,
          messages: [
            { role: "system", content: systemPrompt },
            ...history.map((m) => ({ role: m.role, content: m.content })),
            { role: "user", content: userMessage },
          ],
        }),
        signal: abortRef.current.signal,
      });

      if (!resp.ok) {
        const err = await resp.json();
        throw new Error(err.error?.message || `API error: ${resp.status}`);
      }

      return streamOpenAIResponse(resp);
    }
  };

  const streamAnthropicResponse = async (resp: Response): Promise<string> => {
    const reader = resp.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    let full = "";
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6);
        if (data === "[DONE]") break;

        try {
          const event = JSON.parse(data);
          if (event.type === "content_block_delta" && event.delta?.text) {
            full += event.delta.text;
            setStreamingContent(full);
            streamingRef.current = full;
          }
        } catch {
          // skip malformed events
        }
      }
    }
    return full;
  };

  const streamOpenAIResponse = async (resp: Response): Promise<string> => {
    const reader = resp.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    let full = "";
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6);
        if (data === "[DONE]") break;

        try {
          const event = JSON.parse(data);
          const delta = event.choices?.[0]?.delta?.content;
          if (delta) {
            full += delta;
            setStreamingContent(full);
            streamingRef.current = full;
          }
        } catch {
          // skip malformed events
        }
      }
    }
    return full;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(inputValue);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleSuggestionClick = (text: string) => {
    sendMessage(text);
  };

  const handleDismissConnect = () => {
    setConnectDismissed(true);
    try {
      localStorage.setItem("shogun_connect_dismissed", "true");
    } catch {
      // ignore
    }
  };

  // Clean markdown/emoji artifacts from AI responses
  const cleanResponse = (text: string): string => {
    return text
      .replace(/^#{1,6}\s*/gm, "")       // Remove # ## ### headers
      .replace(/\*\*(.*?)\*\*/g, "$1")    // Remove **bold** markers
      .replace(/\*(.*?)\*/g, "$1")        // Remove *italic* markers
      .replace(/`{3}[\s\S]*?`{3}/g, (m) => m) // Keep code blocks as-is
      .replace(/[🚀🔗🎯📊💡⚡🔍🏗️📌🔑💰🎉✅❌⚠️📝🔒🌐🎨🔧]/g, "") // Remove common emoji
      .trim();
  };

  const handleCopyMessage = (content: string) => {
    navigator.clipboard.writeText(content).catch(() => {});
  };

  const exportAsMarkdown = () => {
    const md = messages.map((m) => m.role === "user" ? `**You:** ${m.content}` : `**SHOGUN:** ${m.content}`).join("\n\n---\n\n");
    navigator.clipboard.writeText(md).catch(() => {});
  };

  const hasMessages = messages.length > 0 || loading;

  // Hidden file input for attach
  const fileInput = (
    <input
      type="file"
      ref={fileInputRef}
      style={{ display: "none" }}
      onChange={handleFileChange}
    />
  );

  // ── Modals ──
  const modals = (
    <>
      {chatLibOpen && (() => {
        const CATS = ["All", "Productivity", "Communication", "Information", "Brainstorming", "Coaching", "Performance", "Life"];
        const PROMPTS = [
          { t: "Turn My Goals Into a Plan", c: "Productivity", p: "Help me break down my current goals into actionable weekly plans with specific milestones and deadlines." },
          { t: "90-Minute Deep Work Focus", c: "Productivity", p: "Help me plan a focused 90-minute deep work session. Based on what I've been working on, what should I prioritize right now?" },
          { t: "Project Planning Assistance", c: "Productivity", p: "Help me create a detailed project plan for my current work. Include timeline, key milestones, risks, and resource needs." },
          { t: "Daily + Weekly Priority Planner", c: "Productivity", p: "Look at what I've been working on recently and help me prioritize my tasks for today and this week. What's most urgent and important?" },
          { t: "Weekly Action Item Checklist", c: "Productivity", p: "Based on my recent meetings, conversations, and work, create a comprehensive checklist of action items I should complete this week." },
          { t: "Weekly Review + Workflow Analysis", c: "Performance", p: "Help me do a thorough weekly review. Analyze my workflow patterns, what went well, what could be improved, and suggest optimizations." },
          { t: "Morning Clarity Journal", c: "Life", p: "Guide me through a quick morning reflection. What are my top intentions for today? What am I grateful for? What's one thing I want to accomplish?" },
          { t: "End of Day Reflection Coach", c: "Coaching", p: "Help me reflect on my day. What did I accomplish? What challenged me? What should I carry over to tomorrow? What can I learn from today?" },
          { t: "Email Draft Assistant", c: "Communication", p: "Based on my recent conversations and context, help me draft a clear, professional email. I'll tell you who it's for and the key points." },
          { t: "Meeting Prep Brief", c: "Communication", p: "Prepare me for my upcoming meeting. Summarize the relevant context from my recent work, suggest talking points, and identify key questions to address." },
          { t: "Research Deep Dive", c: "Information", p: "I want to deeply research a topic. Help me explore it thoroughly with background, current trends, key players, and actionable insights." },
          { t: "Brainstorm New Ideas", c: "Brainstorming", p: "Let's brainstorm. Based on what I've been working on, help me generate creative ideas and unexpected approaches. Think outside the box." },
          { t: "Performance Self-Review", c: "Performance", p: "Help me write a self-review of my recent work performance. Reference specific projects and accomplishments from my work context." },
          { t: "Work-Life Balance Check", c: "Life", p: "Analyze my recent work patterns. Am I maintaining a healthy balance? Where am I spending too much or too little time? Suggest adjustments." },
        ];
        const filtered = chatLibCat === "All" ? PROMPTS : PROMPTS.filter((p) => p.c === chatLibCat);
        return (
          <ModalBackdrop onClick={() => setChatLibOpen(false)}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: 600, maxHeight: "70vh", background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "var(--space-lg) var(--space-lg) var(--space-md)" }}>
                <span style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)" }}>Chat library</span>
                <button onClick={() => setChatLibOpen(false)} style={{ background: "none", border: "none", color: "var(--text-disabled)", fontSize: 18, cursor: "pointer" }}>x</button>
              </div>
              <div style={{ padding: "0 var(--space-lg) var(--space-md)", display: "flex", gap: 6, flexWrap: "wrap" }}>
                {CATS.map((cat) => (
                  <button key={cat} onClick={() => setChatLibCat(cat)} style={{
                    padding: "4px 12px", fontSize: "var(--size-xs)", borderRadius: "var(--radius-full)", cursor: "pointer", border: "1px solid var(--border)", fontFamily: "var(--font-sans)",
                    background: chatLibCat === cat ? "var(--text-primary)" : "transparent",
                    color: chatLibCat === cat ? "var(--bg-base)" : "var(--text-secondary)",
                    fontWeight: chatLibCat === cat ? 600 : 400,
                    transition: "all var(--transition-fast)",
                  }}>{cat}</button>
                ))}
              </div>
              <div style={{ flex: 1, overflowY: "auto", padding: "0 var(--space-lg) var(--space-lg)" }}>
                {filtered.map((item) => (
                  <button key={item.t} onClick={() => { setChatLibOpen(false); sendMessage(item.p); }} style={{
                    width: "100%", textAlign: "left", padding: "12px 16px", marginBottom: 6,
                    background: "var(--bg-surface-alt)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)",
                    color: "var(--text-primary)", fontSize: "var(--size-sm)", cursor: "pointer", fontFamily: "var(--font-sans)",
                    transition: "border-color var(--transition-fast)",
                  }}
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = "var(--gold-dim)")}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = "var(--border)")}
                  >{item.t}</button>
                ))}
                {filtered.length === 0 && (
                  <p style={{ textAlign: "center", color: "var(--text-disabled)", fontSize: "var(--size-sm)", padding: "var(--space-xl)" }}>No prompts in this category</p>
                )}
              </div>
            </div>
          </ModalBackdrop>
        );
      })()}
      {/* Image Generation Modal */}
      {showImageModal && (
        <ModalBackdrop onClick={() => { setShowImageModal(false); setImagePrompt(""); setGeneratedImageUrl(null); }}>
          <div style={{
            width: 480, background: "var(--bg-surface)", border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)", padding: "var(--space-lg)",
            animation: "scaleIn 150ms ease-out both",
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "var(--space-md)" }}>
              <h2 style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>Generate Image</h2>
              <button onClick={() => { setShowImageModal(false); setImagePrompt(""); setGeneratedImageUrl(null); }} style={{
                background: "transparent", border: "none", color: "var(--text-secondary)", cursor: "pointer", padding: 4, fontSize: 18, lineHeight: 1, display: "flex", alignItems: "center",
              }}>&times;</button>
            </div>

            {!chatSettings?.apiKey ? (
              <div style={{ padding: "var(--space-md)", background: "var(--bg-surface-alt)", borderRadius: "var(--radius-md)", color: "var(--text-secondary)", fontSize: "var(--size-sm)", textAlign: "center" }}>
                Add your OpenAI API key in Settings to generate images
              </div>
            ) : (
              <>
                <textarea
                  value={imagePrompt}
                  onChange={(e) => setImagePrompt(e.target.value)}
                  placeholder="Describe the image you want to create..."
                  rows={4}
                  style={{
                    width: "100%", background: "var(--bg-input)", border: "1px solid var(--border)",
                    borderRadius: "var(--radius-md)", padding: "12px 14px", color: "var(--text-primary)",
                    fontSize: "var(--size-base)", fontFamily: "var(--font-sans)", resize: "vertical", outline: "none",
                    lineHeight: 1.5,
                  }}
                />

                <button
                  onClick={handleGenerateImage}
                  disabled={imageLoading || !imagePrompt.trim()}
                  style={{
                    width: "100%", marginTop: "var(--space-md)", padding: "12px 0",
                    background: imageLoading || !imagePrompt.trim() ? "var(--gold-dim)" : "var(--gold)",
                    color: "#0A0A0A", border: "none", borderRadius: "var(--radius-md)",
                    fontSize: "var(--size-base)", fontWeight: 600, cursor: imageLoading || !imagePrompt.trim() ? "default" : "pointer",
                    fontFamily: "var(--font-sans)", transition: "background var(--transition-fast)",
                  }}
                >
                  {imageLoading ? "Generating..." : "Generate"}
                </button>

                {generatedImageUrl && (
                  <div style={{ marginTop: "var(--space-md)" }}>
                    <img
                      src={generatedImageUrl}
                      alt="Generated image"
                      style={{
                        width: "100%", borderRadius: "var(--radius-md)",
                        border: "1px solid var(--border)",
                      }}
                    />
                    <button
                      onClick={handleDownloadImage}
                      style={{
                        width: "100%", marginTop: "var(--space-sm)", padding: "10px 0",
                        background: "var(--bg-surface-alt)", color: "var(--text-primary)",
                        border: "1px solid var(--border)", borderRadius: "var(--radius-md)",
                        fontSize: "var(--size-sm)", fontWeight: 500, cursor: "pointer",
                        fontFamily: "var(--font-sans)",
                      }}
                    >
                      Download
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </ModalBackdrop>
      )}

      {/* Connect Gmail / Google Calendar Modal */}
      {connectModal && (
        <ModalBackdrop onClick={() => { setConnectModal(null); setConnectLoading(false); }}>
          <div style={{
            width: 500, background: "var(--bg-surface)", border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)", padding: "var(--space-lg)",
            animation: "scaleIn 150ms ease-out both",
          }}>
            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "var(--space-lg)" }}>
              <h2 style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>
                {connectModal === "gmail" ? "Connect Gmail" : "Connect Google Calendar"}
              </h2>
              <button onClick={() => { setConnectModal(null); setConnectLoading(false); }} style={{
                background: "transparent", border: "none", color: "var(--text-secondary)", cursor: "pointer", padding: 4, fontSize: 18, lineHeight: 1, display: "flex", alignItems: "center",
              }}>&times;</button>
            </div>

            {/* Two icons with dots */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "var(--space-lg)", marginBottom: "var(--space-lg)", padding: "var(--space-md) 0" }}>
              {/* SHOGUN logo */}
              <div style={{
                width: 48, height: 48, display: "flex", alignItems: "center", justifyContent: "center",
                background: "var(--bg-surface-alt)", borderRadius: "var(--radius-lg)",
              }}>
                <KamonLogo />
              </div>
              {/* Dots */}
              <span style={{ color: "var(--text-disabled)", fontSize: "var(--size-lg)", letterSpacing: 4 }}>&middot;&middot;&middot;</span>
              {/* Service icon */}
              <div style={{
                width: 48, height: 48, display: "flex", alignItems: "center", justifyContent: "center",
                background: "var(--bg-surface-alt)", borderRadius: "var(--radius-lg)",
              }}>
                {connectModal === "gmail" ? <GmailSvgIcon /> : <CalendarSvgIcon />}
              </div>
            </div>

            {/* Info rows */}
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)", marginBottom: "var(--space-lg)" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-sm)", color: "var(--text-secondary)", fontSize: "var(--size-sm)", lineHeight: 1.5 }}>
                <ExternalLinkIcon />
                <span>You'll sign in on {connectModal === "gmail" ? "Gmail" : "Google Calendar"}'s page and return here when done.</span>
              </div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-sm)", color: "var(--text-secondary)", fontSize: "var(--size-sm)", lineHeight: 1.5 }}>
                <ShieldIcon />
                <span>Your data is used only to answer your questions. You can revoke access anytime. <a href="https://syogun.com/privacy" target="_blank" rel="noopener noreferrer" style={{ color: "var(--text-secondary)", textDecoration: "underline" }}>Privacy policy</a></span>
              </div>
            </div>

            {/* Continue button */}
            <button
              onClick={() => handleConnect(connectModal)}
              disabled={connectLoading}
              style={{
                width: "100%", padding: "14px 0",
                background: connectLoading ? "#d4d0ca" : "#F0EDE8",
                color: "#1A1A1A", border: "none", borderRadius: "var(--radius-md)",
                fontSize: "var(--size-base)", fontWeight: 600, cursor: connectLoading ? "default" : "pointer",
                fontFamily: "var(--font-sans)", transition: "background var(--transition-fast)",
              }}
            >
              {connectLoading ? "Connecting..." : `Continue to ${connectModal === "gmail" ? "Gmail" : "Google Calendar"}`}
            </button>
          </div>
        </ModalBackdrop>
      )}
    </>
  );

  // ── Empty state (Littlebird home) ──
  if (!hasMessages) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          overflow: "hidden",
        }}
      >
        {fileInput}
        {modals}
        {/* Scrollable content area */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            paddingTop: "30vh",
            paddingBottom: "var(--space-2xl)",
            paddingLeft: "var(--space-lg)",
            paddingRight: "var(--space-lg)",
          }}
        >
          {/* Title */}
          <h1
            style={{
              fontSize: "var(--size-lg)",
              fontWeight: 500,
              color: "var(--text-primary)",
              textAlign: "center",
              marginBottom: "var(--space-lg)",
              lineHeight: 1.3,
            }}
          >
            {t("chat.title")}
          </h1>

          {/* Input card */}
          <InputCard
            inputValue={inputValue}
            setInputValue={setInputValue}
            inputFocused={inputFocused}
            setInputFocused={setInputFocused}
            onKeyDown={handleKeyDown}
            onSend={() => sendMessage(inputValue)}
            loading={loading}
            onStop={handleStop}
            deepResearch={deepResearch}
            setDeepResearch={setDeepResearch}
            isRecording={isRecording}
            onStartVoice={startVoiceInput}
            onStopVoice={stopVoiceInput}
            onOpenSettings={onOpenSettings}
            onOpenSettingsSection={onOpenSettingsSection}
            onAttach={handleAttach}
            onShowImageModal={() => setShowImageModal(true)}
            onShowConnectModal={(service) => setConnectModal(service)}
            inputRef={inputRef}
            t={t}
          />

          {/* Connect your apps row */}
          {!connectDismissed && (
            <div
              style={{
                width: "100%",
                maxWidth: 620,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: "var(--space-md)",
                padding: "0 2px",
                cursor: "pointer",
              }}
              onClick={() => onOpenSettings?.()}
            >
              <span
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--text-secondary)",
                }}
              >
                Connect your apps to get better answers
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <AppIconSquare color="#4285F4" />
                <AppIconSquare color="#E01E5A" />
                <AppIconSquare color="#D44638" />
                <AppIconSquare color="#7B68EE" />
                <AppIconSquare color="#00A67E" />
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDismissConnect();
                  }}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "var(--text-secondary)",
                    cursor: "pointer",
                    padding: "0 0 0 4px",
                    fontSize: 14,
                    lineHeight: 1,
                    display: "flex",
                    alignItems: "center",
                  }}
                  title="Dismiss"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {/* Suggestion pills */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "var(--space-sm)",
              marginTop: "var(--space-lg)",
              maxWidth: 620,
              width: "100%",
            }}
          >
            {suggestions.map((text, i) => (
              <button
                key={i}
                onClick={() => handleSuggestionClick(text)}
                style={{
                  background: "transparent",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-full)",
                  padding: "8px 18px",
                  color: "var(--text-primary)",
                  fontSize: "var(--size-sm)",
                  cursor: "pointer",
                  transition: "background var(--transition-fast), border-color var(--transition-fast)",
                  whiteSpace: "nowrap",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "var(--bg-surface-alt)";
                  e.currentTarget.style.borderColor = "var(--gold-dim)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "transparent";
                  e.currentTarget.style.borderColor = "var(--border)";
                }}
              >
                {text}
              </button>
            ))}
            {/* Chat library pill */}
            <button
              onClick={() => setChatLibOpen(true)}
              style={{
                background: "transparent",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-full)",
                padding: "8px 18px",
                color: "var(--text-primary)",
                fontSize: "var(--size-sm)",
                cursor: "pointer",
                transition: "background var(--transition-fast), border-color var(--transition-fast)",
                display: "flex",
                alignItems: "center",
                gap: 6,
                whiteSpace: "nowrap",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "var(--bg-surface-alt)";
                e.currentTarget.style.borderColor = "var(--gold-dim)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.borderColor = "var(--border)";
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              Chat library
            </button>
          </div>

          {/* API key missing banner */}
          {!chatSettings?.apiKey && !error && (
            <div
              className="animate-fadeIn"
              style={{
                maxWidth: 620,
                width: "100%",
                marginTop: "var(--space-md)",
                padding: "var(--space-md)",
                fontSize: "var(--size-sm)",
                background: "var(--gold-glow)",
                border: "1px solid var(--gold-dim)",
                color: "var(--text-primary)",
                borderRadius: "var(--radius-md)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "var(--space-md)",
              }}
            >
              <div>
                <span style={{ fontWeight: 600, color: "var(--text-gold)" }}>API key required</span>
                <span style={{ color: "var(--text-secondary)", marginLeft: 8 }}>
                  Add your Claude, GPT, or Gemini key to start chatting.
                </span>
              </div>
              <button
                onClick={() => onOpenSettingsSection?.("byok") ?? onOpenSettings?.()}
                className="btn-gold btn-press"
                style={{
                  borderRadius: "var(--radius-md)",
                  padding: "6px 16px",
                  fontSize: "var(--size-xs)",
                  fontFamily: "var(--font-sans)",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                Open Settings
              </button>
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div
              className="animate-slideUp"
              style={{
                maxWidth: 620,
                width: "100%",
                marginTop: "var(--space-md)",
                padding: "var(--space-sm) var(--space-md)",
                fontSize: "var(--size-xs)",
                background: error.includes("API key") || error.includes("No API key")
                  ? "var(--gold-glow)"
                  : error.includes("fetch") || error.includes("network") || error.includes("Failed to fetch")
                  ? "rgba(58, 110, 168, 0.1)"
                  : "rgba(184, 68, 85, 0.1)",
                color: error.includes("API key") || error.includes("No API key")
                  ? "var(--text-gold)"
                  : error.includes("fetch") || error.includes("network") || error.includes("Failed to fetch")
                  ? "var(--status-info)"
                  : "var(--status-error)",
                borderRadius: "var(--radius-md)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span>
                {error.includes("No API key")
                  ? "API key not configured."
                  : error.includes("Failed to fetch") || error.includes("network")
                  ? "Network error. Check your connection and try again."
                  : error}
              </span>
              {(error.includes("API key") || error.includes("No API key")) && (
                <button
                  onClick={() => onOpenSettingsSection?.("byok") ?? onOpenSettings?.()}
                  style={{
                    background: "transparent",
                    border: "1px solid var(--gold-dim)",
                    borderRadius: "var(--radius-md)",
                    color: "var(--text-gold)",
                    fontSize: "var(--size-xs)",
                    padding: "4px 12px",
                    cursor: "pointer",
                    fontFamily: "var(--font-sans)",
                    whiteSpace: "nowrap",
                    marginLeft: "var(--space-sm)",
                    flexShrink: 0,
                  }}
                >
                  Settings
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Chat thread view ──
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        overflow: "hidden",
      }}
    >
      {fileInput}
      {modals}
      {/* Top bar with thread title */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: 48,
          borderBottom: "1px solid var(--border)",
          padding: "0 var(--space-md)",
          flexShrink: 0,
          position: "relative",
        }}
        data-tauri-drag-region
      >
        <span
          style={{
            fontSize: "var(--size-sm)",
            fontWeight: 500,
            color: "var(--text-primary)",
          }}
        >
          {threadTitle}
        </span>
        {/* Right: 3 action buttons — Actions, Star, Share */}
        <div
          style={{
            position: "absolute",
            right: "var(--space-md)",
            display: "flex",
            gap: 4,
            alignItems: "center",
          }}
        >
          {/* Actions (opens ⌘K-style modal) */}
          <button
            onClick={() => setShowActionsMenu((v) => !v)}
            style={{ background: "transparent", border: "none", color: "var(--text-secondary)", cursor: "pointer", padding: 6, display: "flex", alignItems: "center", borderRadius: "var(--radius-sm)", transition: "background var(--transition-fast)" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            title="Actions ⌘K"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
            </svg>
          </button>
          {/* Star / Favorite */}
          <button
            onClick={() => setIsStarred((v) => !v)}
            style={{ background: "transparent", border: "none", color: isStarred ? "var(--gold)" : "var(--text-secondary)", cursor: "pointer", padding: 6, display: "flex", alignItems: "center", borderRadius: "var(--radius-sm)", transition: "all var(--transition-fast)" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            title={isStarred ? "Unstar chat" : "Star chat"}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill={isStarred ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </button>
          {/* Share */}
          <button
            onClick={() => setShowShareModal(true)}
            style={{ background: "transparent", border: "none", color: "var(--text-secondary)", cursor: "pointer", padding: 6, display: "flex", alignItems: "center", borderRadius: "var(--radius-sm)", transition: "background var(--transition-fast)" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            title="Share chat"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" />
            </svg>
          </button>
        </div>

        {/* Actions dropdown menu */}
        {showActionsMenu && (
          <>
            <div style={{ position: "fixed", inset: 0, zIndex: 98 }} onClick={() => setShowActionsMenu(false)} />
            <div style={{
              position: "absolute", right: "var(--space-md)", top: 44, zIndex: 99,
              width: 240, background: "var(--bg-surface)", border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)", padding: "4px 0",
            }}>
              <ActionsMenuItem icon="⭐" label={isStarred ? "Unstar chat" : "Star chat"} onClick={() => { setIsStarred((v) => !v); setShowActionsMenu(false); }} />
              <ActionsMenuItem icon="↗" label="Share Chat" onClick={() => { setShowShareModal(true); setShowActionsMenu(false); }} />
              <ActionsMenuItem icon="📋" label="Export as Markdown" onClick={() => { exportAsMarkdown(); setShowActionsMenu(false); }} />
              <div style={{ height: 1, background: "var(--border)", margin: "4px 0" }} />
              <ActionsMenuItem icon="🗑" label="Delete Chat" danger onClick={() => { onMessagesChange([]); onTitleChange?.("New Chat"); setShowActionsMenu(false); }} />
            </div>
          </>
        )}

        {/* Share modal */}
        {showShareModal && (
          <>
            <div style={{ position: "fixed", inset: 0, zIndex: 98, background: "rgba(0,0,0,0.3)" }} onClick={() => setShowShareModal(false)} />
            <div style={{
              position: "absolute", right: "var(--space-md)", top: 44, zIndex: 99,
              width: 320, background: "var(--bg-surface)", border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)", padding: "var(--space-md)",
            }}>
              <p style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>Share chat</p>
              <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginBottom: "var(--space-md)" }}>Only messages up until now will be shared</p>

              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: "var(--space-md)" }}>
                <button onClick={() => setShareMode("private")} style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "12px 14px",
                  background: shareMode === "private" ? "var(--bg-surface-alt)" : "transparent",
                  border: "1px solid var(--border)", borderRadius: "var(--radius-md)", cursor: "pointer", textAlign: "left",
                }}>
                  <span style={{ fontSize: 16 }}>🔒</span>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)", margin: 0 }}>Private</p>
                    <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", margin: 0 }}>Only you have access</p>
                  </div>
                  {shareMode === "private" && <span style={{ color: "var(--status-info)", fontSize: 16 }}>✓</span>}
                </button>
                <button onClick={() => setShareMode("public")} style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "12px 14px",
                  background: shareMode === "public" ? "var(--bg-surface-alt)" : "transparent",
                  border: "1px solid var(--border)", borderRadius: "var(--radius-md)", cursor: "pointer", textAlign: "left",
                }}>
                  <span style={{ fontSize: 16 }}>🌐</span>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)", margin: 0 }}>Public access</p>
                    <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", margin: 0 }}>Anyone with the link can view</p>
                  </div>
                  {shareMode === "public" && <span style={{ color: "var(--status-info)", fontSize: 16 }}>✓</span>}
                </button>
              </div>

              <button onClick={() => { navigator.clipboard.writeText(`https://syogun.com/chat/shared/${Date.now()}`).then(() => { setShowShareModal(false); }); }} style={{
                width: "100%", padding: "10px 0", fontSize: "var(--size-sm)", fontWeight: 500,
                background: "var(--bg-surface-alt)", border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)", color: "var(--text-primary)", cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
              }}>
                🔗 Create share link
              </button>
            </div>
          </>
        )}
      </div>

      {/* Messages area */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "var(--space-lg) var(--space-xl)",
        }}
      >
        <div
          style={{
            maxWidth: 720,
            margin: "0 auto",
            display: "flex",
            flexDirection: "column",
            gap: 24,
          }}
        >
          {messages.map((msg, i) => (
            <div key={i}>
              {msg.role === "user" ? (
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <div
                    style={{
                      maxWidth: "80%",
                      background: "var(--bg-surface-alt)",
                      borderRadius: "var(--radius-lg)",
                      padding: "12px 16px",
                      color: "var(--text-primary)",
                      fontSize: "var(--size-base)",
                      lineHeight: 1.6,
                    }}
                  >
                    {msg.content}
                  </div>
                </div>
              ) : (
                <div>
                  <div
                    style={{
                      fontSize: "var(--size-base)",
                      color: "var(--text-primary)",
                      lineHeight: 1.7,
                      whiteSpace: "pre-wrap",
                      padding: "4px 0",
                    }}
                  >
                    {msg.content}
                  </div>
                  {/* Action icons for assistant messages */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                      marginTop: 6,
                    }}
                  >
                    <ToolbarIconButton
                      title="Copy"
                      onClick={() => handleCopyMessage(msg.content)}
                    >
                      <CopyIcon />
                    </ToolbarIconButton>
                    <ToolbarIconButton title="Good response">
                      <ThumbUpIcon />
                    </ToolbarIconButton>
                    <ToolbarIconButton title="Bad response">
                      <ThumbDownIcon />
                    </ToolbarIconButton>
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Streaming content */}
          {loading && streamingContent && (
            <div>
              <div
                style={{
                  fontSize: "var(--size-base)",
                  color: "var(--text-primary)",
                  lineHeight: 1.7,
                  whiteSpace: "pre-wrap",
                  padding: "4px 0",
                }}
              >
                {streamingContent}
              </div>
            </div>
          )}

          {/* Loading indicator */}
          {loading && !streamingContent && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 0",
                color: "var(--text-secondary)",
                fontSize: "var(--size-sm)",
              }}
            >
              <span className="animate-pulse">{t("chat.thinking")}</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div
          className="animate-slideUp"
          style={{
            padding: "var(--space-sm) var(--space-xl)",
            fontSize: "var(--size-xs)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: error.includes("API key") || error.includes("No API key")
              ? "var(--gold-glow)"
              : error.includes("fetch") || error.includes("network") || error.includes("Failed to fetch")
              ? "rgba(58, 110, 168, 0.1)"
              : "rgba(184, 68, 85, 0.1)",
            color: error.includes("API key") || error.includes("No API key")
              ? "var(--text-gold)"
              : error.includes("fetch") || error.includes("network") || error.includes("Failed to fetch")
              ? "var(--status-info)"
              : "var(--status-error)",
            borderTop: `1px solid ${error.includes("API key") ? "var(--gold-dim)" : error.includes("fetch") ? "var(--status-info)" : "var(--status-error)"}`,
          }}
        >
          <span>
            {error.includes("No API key")
              ? "API key not configured. Add your key in Settings to chat."
              : error.includes("Failed to fetch") || error.includes("network")
              ? "Network error. Check your connection and try again."
              : error}
          </span>
          {(error.includes("API key") || error.includes("No API key")) && (
            <button
              onClick={() => onOpenSettingsSection?.("byok") ?? onOpenSettings?.()}
              style={{
                background: "transparent",
                border: "1px solid var(--gold-dim)",
                borderRadius: "var(--radius-md)",
                color: "var(--text-gold)",
                fontSize: "var(--size-xs)",
                padding: "4px 12px",
                cursor: "pointer",
                fontFamily: "var(--font-sans)",
                whiteSpace: "nowrap",
                marginLeft: "var(--space-sm)",
                flexShrink: 0,
              }}
            >
              Settings
            </button>
          )}
        </div>
      )}

      {/* Bottom input bar — sticky */}
      <div
        style={{
          borderTop: "1px solid var(--border)",
          padding: "var(--space-md) var(--space-xl)",
          flexShrink: 0,
          display: "flex",
          justifyContent: "center",
        }}
      >
        <InputCard
          inputValue={inputValue}
          setInputValue={setInputValue}
          inputFocused={inputFocused}
          setInputFocused={setInputFocused}
          onKeyDown={handleKeyDown}
          onSend={() => sendMessage(inputValue)}
          loading={loading}
          onStop={handleStop}
          deepResearch={deepResearch}
          setDeepResearch={setDeepResearch}
          isRecording={isRecording}
          onStartVoice={startVoiceInput}
          onStopVoice={stopVoiceInput}
          onOpenSettings={onOpenSettings}
          onOpenSettingsSection={onOpenSettingsSection}
          onAttach={handleAttach}
          onShowImageModal={() => setShowImageModal(true)}
          onShowConnectModal={(service) => setConnectModal(service)}
          inputRef={inputRef}
          t={t}
        />
      </div>
    </div>
  );
}

function ActionsMenuItem({ icon, label, danger, onClick }: { icon: string; label: string; danger?: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        width: "100%", display: "flex", alignItems: "center", gap: 10,
        padding: "10px 16px", fontSize: "var(--size-sm)",
        color: danger ? "var(--status-error)" : "var(--text-primary)",
        background: "transparent", border: "none", cursor: "pointer",
        textAlign: "left", transition: "background var(--transition-fast)",
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-alt)")}
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >
      <span style={{ width: 20, textAlign: "center" }}>{icon}</span>
      {label}
    </button>
  );
}
