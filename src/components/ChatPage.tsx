import { useState, useRef, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface ChatSettings {
  apiKey: string;
  provider: "anthropic" | "openai";
}

function ChatPage() {
  const { t } = useI18n();

  const suggestedPrompts = [
    t("chat.prompt_summary"),
    t("chat.prompt_decisions"),
    t("chat.prompt_email"),
    t("chat.prompt_tasks"),
  ];
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [chatSettings, setChatSettings] = useState<ChatSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    invoke<{
      api_keys: Array<{ provider: string; key: string; enabled: boolean }>;
    }>("get_settings").then((settings) => {
      const key = settings.api_keys.find((k) => k.enabled);
      if (key) {
        setChatSettings({
          apiKey: key.key,
          provider: key.provider as "anthropic" | "openai",
        });
      }
    });
  }, []);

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

  const sendMessage = async (text: string) => {
    if (!text.trim() || loading) return;
    setError(null);

    const userMsg: Message = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    setStreamingContent("");

    try {
      const context = await getContext();
      const response = await callLLMStreaming(text, context, messages);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: response },
      ]);
      setStreamingContent("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Error: ${msg}` },
      ]);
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
        "No API key configured. Go to Settings → API Keys to add your key.",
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

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleNewChat = () => {
    setMessages([]);
    setStreamingContent("");
    setError(null);
    setInput("");
    inputRef.current?.focus();
  };

  // Empty state
  if (messages.length === 0 && !loading) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-8">
        <h2
          className="text-2xl font-bold mb-2"
          style={{ color: "var(--text-primary)", fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "0.1em" }}
        >
          {t("chat.title")}
        </h2>
        <p className="text-sm mb-8" style={{ color: "var(--text-secondary)" }}>
          {t("chat.subtitle")}
        </p>

        <div className="w-full max-w-2xl">
          <div
            className="relative"
            style={{ border: "1px solid var(--border)", background: "var(--bg-secondary)" }}
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t("chat.placeholder")}
              rows={3}
              className="w-full bg-transparent px-4 py-3 text-sm outline-none resize-none"
              style={{ color: "var(--text-primary)" }}
              autoFocus
            />
            <div className="flex items-center justify-between px-4 pb-3">
              <div className="flex items-center gap-2">
                {!chatSettings && (
                  <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    {t("chat.no_key")}
                  </span>
                )}
                {chatSettings && (
                  <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    {t("chat.using")} {chatSettings.provider === "anthropic" ? "Claude" : "GPT-4o"}
                  </span>
                )}
              </div>
              <button
                onClick={() => sendMessage(input)}
                disabled={!input.trim() || loading}
                className="p-1.5 transition-opacity disabled:opacity-30"
                style={{ background: "var(--accent)" }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--bg-primary)" strokeWidth="2">
                  <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mt-6 max-w-2xl justify-center">
          {suggestedPrompts.map((prompt) => (
            <button
              key={prompt}
              onClick={() => sendMessage(prompt)}
              className="text-xs px-3 py-2 transition-opacity hover:opacity-80"
              style={{
                border: "1px solid var(--border)",
                color: "var(--text-secondary)",
              }}
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Chat view
  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div
        className="flex items-center justify-between px-8 py-2 border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
          {chatSettings ? `${t("chat.using")} ${chatSettings.provider === "anthropic" ? "Claude" : "GPT-4o"}` : t("chat.no_key_short")}
        </span>
        <button
          onClick={handleNewChat}
          className="text-xs px-3 py-1 transition-opacity hover:opacity-80"
          style={{ color: "var(--text-secondary)", border: "1px solid var(--border)" }}
        >
          {t("chat.new_chat")}
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-8 py-4 space-y-4">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className="max-w-[80%] px-4 py-3 text-sm leading-relaxed"
              style={{
                background:
                  msg.role === "user" ? "var(--accent)" : "var(--bg-secondary)",
                color:
                  msg.role === "user" ? "var(--bg-primary)" : "var(--text-primary)",
                border: msg.role === "assistant" ? "1px solid var(--border)" : "none",
              }}
            >
              <div className="whitespace-pre-wrap">{msg.content}</div>
            </div>
          </div>
        ))}
        {loading && streamingContent && (
          <div className="flex justify-start">
            <div
              className="max-w-[80%] px-4 py-3 text-sm leading-relaxed"
              style={{
                background: "var(--bg-secondary)",
                border: "1px solid var(--border)",
                color: "var(--text-primary)",
              }}
            >
              <div className="whitespace-pre-wrap">{streamingContent}</div>
            </div>
          </div>
        )}
        {loading && !streamingContent && (
          <div className="flex justify-start">
            <div
              className="px-4 py-3 text-sm"
              style={{
                background: "var(--bg-secondary)",
                border: "1px solid var(--border)",
                color: "var(--text-secondary)",
              }}
            >
              <span className="animate-pulse">{t("chat.thinking")}</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Error banner */}
      {error && (
        <div
          className="px-8 py-2 text-xs"
          style={{ background: "rgba(255,68,68,0.1)", color: "#ff4444", borderTop: "1px solid #ff4444" }}
        >
          {error}
        </div>
      )}

      {/* Input */}
      <div className="px-8 py-4 border-t" style={{ borderColor: "var(--border)" }}>
        <div
          className="relative"
          style={{ border: "1px solid var(--border)", background: "var(--bg-secondary)" }}
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("chat.placeholder")}
            rows={2}
            className="w-full bg-transparent px-4 py-3 text-sm outline-none resize-none"
            style={{ color: "var(--text-primary)" }}
          />
          <div className="flex justify-end px-4 pb-3 gap-2">
            {loading && (
              <button
                onClick={handleStop}
                className="p-1.5 text-xs transition-opacity hover:opacity-80"
                style={{ border: "1px solid var(--border)", color: "var(--text-secondary)" }}
              >
                {t("chat.stop")}
              </button>
            )}
            <button
              onClick={() => sendMessage(input)}
              disabled={!input.trim() || loading}
              className="p-1.5 transition-opacity disabled:opacity-30"
              style={{ background: "var(--accent)" }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--bg-primary)" strokeWidth="2">
                <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ChatPage;
