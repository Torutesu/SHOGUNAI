import { useState, useRef, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";

export interface Message {
  role: "user" | "assistant";
  content: string;
}

interface ChatSettings {
  apiKey: string;
  provider: "anthropic" | "openai";
}

interface HomePageProps {
  messages: Message[];
  onMessagesChange: (messages: Message[]) => void;
  threadTitle: string;
  onTitleChange?: (title: string) => void;
  onOpenSettings?: () => void;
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
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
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
  onAttach,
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
  onAttach: () => void;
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
        border: `1px solid ${inputFocused ? "var(--gold-dim)" : "var(--border)"}`,
        borderRadius: "var(--radius-lg)",
        overflow: "visible",
        transition: "border-color var(--transition-fast)",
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
                label="Create Image (coming soon)"
                disabled
              />
              <AttachMenuItem
                icon={<GearIcon />}
                label="Manage integrations"
                onClick={() => {
                  setAttachMenuOpen(false);
                  onOpenSettings?.();
                }}
              />
              <AttachMenuItem
                icon={<MailIcon />}
                label="Connect Gmail"
                onClick={() => {
                  setAttachMenuOpen(false);
                  onOpenSettings?.();
                }}
              />
              <AttachMenuItem
                icon={<CalendarIcon />}
                label="Connect Google Calendar"
                onClick={() => {
                  setAttachMenuOpen(false);
                  onOpenSettings?.();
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
                <AttachMenuItem icon={<ImageIcon />} label="Create Image" disabled />
                <AttachMenuItem icon={<GearIcon />} label="Manage integrations" onClick={() => { setShowSettingsMenu(false); onOpenSettings?.(); }} />
                <AttachMenuItem icon={<MailIcon />} label="Connect Gmail" onClick={() => { setShowSettingsMenu(false); onOpenSettings?.(); }} />
                <AttachMenuItem icon={<CalendarIcon />} label="Connect Google Calendar" onClick={() => { setShowSettingsMenu(false); onOpenSettings?.(); }} />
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

        {/* Stop button when loading */}
        {loading && (
          <button
            onClick={onStop}
            style={{
              background: "transparent",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              padding: "4px 10px",
              color: "var(--text-secondary)",
              fontSize: "var(--size-xs)",
              cursor: "pointer",
            }}
          >
            {t("chat.stop")}
          </button>
        )}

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

        {/* Send button */}
        <button
          onClick={onSend}
          disabled={loading}
          title="Send"
          style={{
            background: "var(--gold)",
            border: "none",
            borderRadius: "var(--radius-full)",
            width: 28,
            height: 28,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: isEmpty || loading ? "default" : "pointer",
            color: "#0A0A0A",
            opacity: isEmpty || loading ? 0.3 : 1,
            padding: 0,
            flexShrink: 0,
            transition: "opacity var(--transition-fast)",
          }}
        >
          <ArrowUpIcon />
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
}: HomePageProps) {
  const { t, locale } = useI18n();
  const [inputValue, setInputValue] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [deepResearch, setDeepResearch] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [chatSettings, setChatSettings] = useState<ChatSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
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

  // Load API key settings
  useEffect(() => {
    invoke<{
      api_keys: Array<{ provider: string; key: string; enabled: boolean }>;
    }>("get_settings")
      .then((settings) => {
        const key = settings.api_keys.find((k) => k.enabled);
        if (key) {
          setChatSettings({
            apiKey: key.key,
            provider: key.provider as "anthropic" | "openai",
          });
        }
      })
      .catch(() => {});
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  const getContext = useCallback(async (): Promise<string> => {
    try {
      const captures = await invoke<
        Array<{
          app_name: string;
          window_title: string;
          content: string;
          captured_at: string;
        }>
      >("get_recent_captures", { limit: 30 });

      return captures
        .map(
          (c) =>
            `[${c.captured_at}] ${c.app_name} — ${c.window_title}\n${c.content.slice(0, 300)}`,
        )
        .join("\n---\n");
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

    if (messages.length === 0 && onTitleChange) {
      onTitleChange(generateTitle(text));
    }

    try {
      const context = await getContext();
      const response = await callLLMStreaming(text, context, messages);
      const finalMessages = [
        ...newMessages,
        { role: "assistant" as const, content: response },
      ];
      onMessagesChange(finalMessages);
      setStreamingContent("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      const finalMessages = [
        ...newMessages,
        { role: "assistant" as const, content: `Error: ${msg}` },
      ];
      onMessagesChange(finalMessages);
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

    const deepResearchPrefix = deepResearch
      ? "You are in Deep Research mode. Provide thorough, comprehensive analysis. Use all available Work Memory context. Structure your response with headers, bullet points, and detailed explanations.\n\n"
      : "";

    const systemPrompt = `${deepResearchPrefix}You are SHOGUN, an AI assistant with access to the user's Work Memory — everything they've seen on their screen. Use this context to give informed, specific answers. Be concise and actionable.

Here is the user's recent Work Memory:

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
          max_tokens: 4096,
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
    } else {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${chatSettings.apiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o",
          max_tokens: 4096,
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
            onAttach={handleAttach}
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
              onClick={() => onOpenSettings?.()}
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

          {/* Error banner */}
          {error && (
            <div
              style={{
                maxWidth: 620,
                width: "100%",
                marginTop: "var(--space-md)",
                padding: "var(--space-sm) var(--space-md)",
                fontSize: "var(--size-xs)",
                background: "rgba(184, 68, 85, 0.1)",
                color: "var(--status-error)",
                borderRadius: "var(--radius-md)",
              }}
            >
              {error}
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
          style={{
            padding: "var(--space-sm) var(--space-xl)",
            fontSize: "var(--size-xs)",
            background: "rgba(184, 68, 85, 0.1)",
            color: "var(--status-error)",
            borderTop: "1px solid var(--status-error)",
          }}
        >
          {error}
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
          onAttach={handleAttach}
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
