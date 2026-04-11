import { useState, useRef, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { providers, defaultModels, streamSSE, deepResearch } from "./useStream";

// ── Types ──

export interface Message {
  role: "user" | "assistant";
  content: string;
}

export interface ChatSettings {
  apiKey: string;
  provider: "anthropic" | "openai" | "google";
}

interface UseChatOptions {
  messages: Message[];
  onMessagesChange: (messages: Message[]) => void;
  onTitleChange?: (title: string) => void;
  deepResearchEnabled?: boolean;
}

interface UseChatReturn {
  inputValue: string;
  setInputValue: React.Dispatch<React.SetStateAction<string>>;
  loading: boolean;
  streamingContent: string;
  error: string | null;
  chatSettings: ChatSettings | null;
  sendMessage: (text: string) => Promise<void>;
  stop: () => void;
  clearError: () => void;
}

// ── System prompt builder ──

function buildSystemPrompt(context: string): string {
  return `You are SHOGUNAI, a work assistant with screen context access. Act as a knowledgeable colleague.

Rules: No # ## headings. No ** bold. No emoji. Plain text only. Use - for lists. Match user's language. Never mention AI, timestamps, or technical details. Be direct and actionable.

Context:
${context}`;
}

// ── Response cleaner ──

function cleanResponse(text: string): string {
  return text
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`{3}[\s\S]*?`{3}/g, (m) => m)
    .replace(/[🚀🔗🎯📊💡⚡🔍🏗️📌🔑💰🎉✅❌⚠️📝🔒🌐🎨🔧]/g, "")
    .trim();
}

// ── Title generator ──

function generateTitle(text: string): string {
  const trimmed = text.trim().replace(/\n/g, " ");
  if (trimmed.length <= 50) return trimmed;
  return trimmed.slice(0, 47) + "...";
}

// ── Context builder (screen captures only) ──

async function getContext(
  userMessage: string | undefined,
  deepResearchEnabled: boolean,
): Promise<string> {
  try {
    const limit = deepResearchEnabled ? 20 : 10;
    const contentLen = deepResearchEnabled ? 300 : 150;

    let captures: Array<{
      app_name: string;
      window_title: string;
      content: string;
      captured_at: string;
    }> = [];

    if (userMessage && userMessage.length > 5) {
      try {
        const searchResults = await invoke<typeof captures>("search_captures", {
          query: userMessage.slice(0, 50),
          limit: Math.min(limit, 5),
        });
        if (searchResults.length > 0) captures = searchResults;
      } catch {
        /* fallback below */
      }
    }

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
      } catch {
        /* use what we have */
      }
    }

    const seen = new Set<string>();
    const unique = captures.filter((c) => {
      const key = c.app_name + c.window_title;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return unique
      .map((c) => `${c.app_name} - ${c.window_title}: ${c.content.slice(0, contentLen)}`)
      .join("\n\n");
  } catch {
    return "";
  }
}

// ── Load a specific provider's API key ──

async function loadProviderKey(
  provider: string,
): Promise<string | null> {
  try {
    const settings = await invoke<{
      api_keys: Array<{ provider: string; key: string; enabled: boolean }>;
    }>("get_settings");
    const k = settings.api_keys.find((x) => x.provider === provider && x.key);
    if (k) return k.key;
  } catch {
    /* fallback below */
  }
  return localStorage.getItem(`shogun_apikey_${provider}`);
}

// ── Hook ──

export function useChat({
  messages,
  onMessagesChange,
  onTitleChange,
  deepResearchEnabled = false,
}: UseChatOptions): UseChatReturn {
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const streamingRef = useRef("");
  const [chatSettings, setChatSettings] = useState<ChatSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Load API keys — priority: preferred > anthropic > openai > google
  const loadApiKey = useCallback(() => {
    const preferredProvider = localStorage.getItem("shogun_preferred_provider");
    const providerPriority = preferredProvider
      ? [preferredProvider, "anthropic", "openai", "google"].filter(
          (v, i, a) => a.indexOf(v) === i,
        )
      : ["anthropic", "openai", "google"];

    invoke<{
      api_keys: Array<{ provider: string; key: string; enabled: boolean }>;
    }>("get_settings")
      .then((settings) => {
        for (const p of providerPriority) {
          const k = settings.api_keys.find((x) => x.provider === p && x.enabled && x.key);
          if (k) {
            setChatSettings({ apiKey: k.key, provider: p as "anthropic" | "openai" | "google" });
            return;
          }
        }
        for (const p of providerPriority) {
          const lsKey = localStorage.getItem(`shogun_apikey_${p}`);
          if (lsKey) {
            setChatSettings({ apiKey: lsKey, provider: p as "anthropic" | "openai" | "google" });
            return;
          }
        }
      })
      .catch(() => {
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
    const onFocus = () => loadApiKey();
    window.addEventListener("focus", onFocus);
    const interval = setInterval(loadApiKey, 30000);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(interval);
    };
  }, [loadApiKey]);

  const sendMessage = useCallback(
    async (text: string) => {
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

      const abortController = new AbortController();
      abortRef.current = abortController;

      try {
        const context = await getContext(text, deepResearchEnabled);

        let full = "";
        const onChunk = (delta: string) => {
          full += delta;
          setStreamingContent(full);
          streamingRef.current = full;
        };

        if (deepResearchEnabled) {
          // Deep Research: always uses Gemini with Google Search Grounding
          const geminiKey = await loadProviderKey("google");
          if (!geminiKey) {
            throw new Error("Deep ResearchにはGemini APIキーが必要です。Settingsで設定してください。");
          }

          const stream = deepResearch(
            text,
            messages,
            context,
            geminiKey,
            abortController.signal,
          );
          for await (const delta of stream) {
            onChunk(delta);
          }
        } else {
          // Normal chat: use configured provider
          if (!chatSettings) {
            throw new Error("No API key configured. Go to Settings to add your key.");
          }

          const provider = providers[chatSettings.provider];
          const model = defaultModels[chatSettings.provider];
          const systemPrompt = buildSystemPrompt(context);
          const maxTokens = 2048;

          const stream = streamSSE(
            provider,
            systemPrompt,
            newMessages,
            chatSettings.apiKey,
            model,
            maxTokens,
            abortController.signal,
          );
          for await (const delta of stream) {
            onChunk(delta);
          }
        }

        const response = cleanResponse(full);
        onMessagesChange([...newMessages, { role: "assistant", content: response }]);
        setStreamingContent("");
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes("abort") || msg.includes("Abort") || msg.includes("cancel")) {
          if (streamingRef.current) {
            const cleaned = cleanResponse(streamingRef.current);
            onMessagesChange([...newMessages, { role: "assistant", content: cleaned }]);
          }
          setStreamingContent("");
          streamingRef.current = "";
        } else {
          setError(msg);
          console.error("[SHOGUN] LLM error:", msg);
        }
      } finally {
        setLoading(false);
        abortRef.current = null;
      }
    },
    [chatSettings, messages, onMessagesChange, onTitleChange, loading, deepResearchEnabled],
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    inputValue,
    setInputValue,
    loading,
    streamingContent,
    error,
    chatSettings,
    sendMessage,
    stop,
    clearError,
  };
}
