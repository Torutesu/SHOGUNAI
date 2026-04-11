import { useRef, useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { useChat } from "../hooks/useChat";
import type { Message } from "../hooks/useChat";

function ChatPage() {
  const { t } = useI18n();

  const [messages, setMessages] = useState<Message[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const {
    inputValue,
    setInputValue,
    loading,
    streamingContent,
    error,
    chatSettings,
    sendMessage,
    stop: handleStop,
  } = useChat({
    messages,
    onMessagesChange: setMessages,
  });

  const suggestedPrompts = [
    t("chat.prompt_summary"),
    t("chat.prompt_decisions"),
    t("chat.prompt_email"),
    t("chat.prompt_tasks"),
  ];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(inputValue);
    }
  };

  const handleNewChat = () => {
    setMessages([]);
    setInputValue("");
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
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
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
                    {t("chat.using")} {chatSettings.provider === "anthropic" ? "Claude" : chatSettings.provider === "google" ? "Gemini" : "GPT-4o"}
                  </span>
                )}
              </div>
              <button
                onClick={() => sendMessage(inputValue)}
                disabled={!inputValue.trim() || loading}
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
          {chatSettings
            ? `${t("chat.using")} ${chatSettings.provider === "anthropic" ? "Claude" : chatSettings.provider === "google" ? "Gemini" : "GPT-4o"}`
            : t("chat.no_key_short")}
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
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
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
              onClick={() => sendMessage(inputValue)}
              disabled={!inputValue.trim() || loading}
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
