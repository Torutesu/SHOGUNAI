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
}

export default function HomePage({ messages, onMessagesChange, threadTitle, onTitleChange }: HomePageProps) {
  const { t } = useI18n();
  const [inputValue, setInputValue] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [agentMode, setAgentMode] = useState(true);
  const [memoryMode, setMemoryMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [chatSettings, setChatSettings] = useState<ChatSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const suggestions = [
    t("home.suggest_draft"),
    t("home.suggest_summary"),
    t("home.suggest_briefing"),
    t("home.suggest_memory"),
  ];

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
    // Take first ~50 chars of the user message as title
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

    // Generate title from first user message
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

    const systemPrompt = `You are SHOGUN, an AI assistant with access to the user's Work Memory — everything they've seen on their screen. Use this context to give informed, specific answers. Be concise and actionable.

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

  const hasMessages = messages.length > 0 || loading;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        overflow: "hidden",
      }}
    >
      {/* Top bar */}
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
        <div
          style={{
            position: "absolute",
            right: "var(--space-md)",
            display: "flex",
            gap: "var(--space-sm)",
            alignItems: "center",
          }}
        >
          {/* Bookmark icon */}
          <button
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-secondary)",
              cursor: "pointer",
              padding: 4,
              display: "flex",
              alignItems: "center",
            }}
            title="Bookmark"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          </button>
          {/* More icon */}
          <button
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-secondary)",
              cursor: "pointer",
              padding: 4,
              display: "flex",
              alignItems: "center",
            }}
            title="More"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="1" />
              <circle cx="19" cy="12" r="1" />
              <circle cx="5" cy="12" r="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* Messages area */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "var(--space-lg) var(--space-xl)",
        }}
      >
        {!hasMessages ? (
          /* Empty state with suggestions */
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              gap: "var(--space-lg)",
            }}
          >
            <h1
              style={{
                fontSize: "var(--size-xl)",
                fontWeight: 600,
                color: "var(--text-primary)",
                textAlign: "center",
                lineHeight: 1.3,
              }}
            >
              {t("home.title")}
            </h1>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "var(--space-sm)",
                width: "100%",
                maxWidth: 560,
              }}
            >
              {suggestions.map((text, i) => (
                <button
                  key={i}
                  onClick={() => handleSuggestionClick(text)}
                  style={{
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-md)",
                    padding: "12px 16px",
                    color: "var(--text-primary)",
                    fontSize: "var(--size-sm)",
                    textAlign: "left",
                    cursor: "pointer",
                    transition: "background var(--transition-fast), border-color var(--transition-fast)",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "var(--bg-surface-alt)";
                    e.currentTarget.style.borderColor = "var(--gold-dim)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "var(--bg-surface)";
                    e.currentTarget.style.borderColor = "var(--border)";
                  }}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Messages list */
          <div style={{ maxWidth: 720, margin: "0 auto", display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
            {messages.map((msg, i) => (
              <div key={i}>
                {msg.role === "user" ? (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "flex-end",
                    }}
                  >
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
                )}
              </div>
            ))}

            {/* Streaming content */}
            {loading && streamingContent && (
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
        )}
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

      {/* Bottom input bar */}
      <div
        style={{
          borderTop: "1px solid var(--border)",
          padding: "var(--space-md) var(--space-xl)",
          flexShrink: 0,
        }}
      >
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <textarea
            ref={inputRef}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            onKeyDown={handleKeyDown}
            placeholder={t("chat.placeholder")}
            rows={2}
            style={{
              width: "100%",
              background: "var(--bg-surface)",
              border: `1px solid ${inputFocused ? "var(--gold)" : "var(--border)"}`,
              borderRadius: "var(--radius-lg)",
              padding: "12px 16px",
              color: "var(--text-primary)",
              fontSize: "var(--size-base)",
              fontFamily: "var(--font-sans)",
              resize: "none",
              outline: "none",
              boxShadow: inputFocused ? "var(--shadow-glow)" : "none",
              transition: "border-color var(--transition-fast), box-shadow var(--transition-fast)",
            }}
          />

          {/* Toolbar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-sm)",
              marginTop: "var(--space-sm)",
            }}
          >
            {/* Attach button */}
            <button
              onClick={() => console.log("[SHOGUN] Attach: coming soon")}
              title={t("common.coming_soon")}
              style={{
                background: "transparent",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
                padding: "6px 10px",
                color: "var(--text-secondary)",
                fontSize: "var(--size-sm)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              + Attach
            </button>

            {/* Context button */}
            <button
              onClick={() => console.log("[SHOGUN] Context: coming soon")}
              title={t("common.coming_soon")}
              style={{
                background: "transparent",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
                padding: "6px 10px",
                color: "var(--text-secondary)",
                fontSize: "var(--size-sm)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              Context
            </button>

            {/* Agent mode pill */}
            <button
              onClick={() => setAgentMode(!agentMode)}
              style={{
                background: agentMode ? "var(--gold)" : "transparent",
                color: agentMode ? "#0A0A0A" : "var(--text-secondary)",
                border: `1px solid ${agentMode ? "var(--gold)" : "var(--border)"}`,
                borderRadius: "var(--radius-full)",
                padding: "4px 14px",
                fontSize: "var(--size-sm)",
                fontWeight: 500,
                cursor: "pointer",
                transition: "all var(--transition-fast)",
              }}
            >
              {t("home.mode_agent")}
            </button>

            {/* Memory mode pill */}
            <button
              onClick={() => setMemoryMode(!memoryMode)}
              style={{
                background: memoryMode ? "var(--gold)" : "transparent",
                color: memoryMode ? "#0A0A0A" : "var(--text-secondary)",
                border: `1px solid ${memoryMode ? "var(--gold)" : "var(--border)"}`,
                borderRadius: "var(--radius-full)",
                padding: "4px 14px",
                fontSize: "var(--size-sm)",
                fontWeight: 500,
                cursor: "pointer",
                transition: "all var(--transition-fast)",
              }}
            >
              {t("home.mode_memory")}
            </button>

            {/* Spacer */}
            <div style={{ flex: 1 }} />

            {/* Stop button (when loading) */}
            {loading && (
              <button
                onClick={handleStop}
                style={{
                  background: "transparent",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  padding: "6px 10px",
                  color: "var(--text-secondary)",
                  fontSize: "var(--size-sm)",
                  cursor: "pointer",
                }}
              >
                {t("chat.stop")}
              </button>
            )}

            {/* Mic icon */}
            <button
              onClick={() => console.log("[SHOGUN] Voice input: coming soon")}
              title={t("common.coming_soon")}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--text-secondary)",
                fontSize: 18,
                cursor: "pointer",
                padding: 4,
                display: "flex",
                alignItems: "center",
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="23" />
                <line x1="8" y1="23" x2="16" y2="23" />
              </svg>
            </button>

            {/* Send button */}
            <button
              onClick={() => sendMessage(inputValue)}
              title="Send"
              disabled={loading}
              style={{
                background: "var(--gold)",
                border: "none",
                borderRadius: "var(--radius-full)",
                width: 36,
                height: 36,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: loading ? "not-allowed" : "pointer",
                color: "#0A0A0A",
                opacity: inputValue.trim() && !loading ? 1 : 0.5,
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
