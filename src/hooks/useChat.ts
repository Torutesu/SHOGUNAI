import { useState, useRef, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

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
  deepResearch?: boolean;
  tavilyApiKey?: string;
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

function buildSystemPrompt(context: string, deepResearch: boolean): string {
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

  return `You are SHOGUNAI, a work assistant with screen context access. Act as a knowledgeable colleague.

Rules: No # ## headings. No ** bold. No emoji. Plain text only. Use - for lists. Match user's language. Never mention AI, timestamps, or technical details. Be direct and actionable.
${deepResearchBlock}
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

// ── Tavily search ──

async function tavilySearch(query: string, apiKey: string): Promise<string> {
  try {
    const resp = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: "advanced",
        max_results: 5,
        include_answer: true,
      }),
    });

    if (!resp.ok) return "";

    const data = await resp.json();
    let result = "";

    if (data.answer) {
      result += `Summary: ${data.answer}\n\n`;
    }

    if (data.results?.length) {
      result += "Sources:\n";
      for (const r of data.results) {
        result += `- ${r.title}: ${r.content?.slice(0, 300)}\n  (${r.url})\n`;
      }
    }

    return result;
  } catch {
    return "";
  }
}

// ── DuckDuckGo fallback ──

async function duckDuckGoSearch(query: string): Promise<string> {
  try {
    const resp = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`
    ).catch(() => null);

    if (!resp?.ok) return "";

    const data = await resp.json();
    let result = "";
    if (data.Abstract) {
      result += `${data.Heading}: ${data.Abstract}\n(Source: ${data.AbstractSource})\n\n`;
    }
    if (data.RelatedTopics?.length) {
      result += "Related information:\n";
      for (const topic of data.RelatedTopics.slice(0, 5)) {
        if (topic.Text) result += `- ${topic.Text}\n`;
      }
    }
    return result;
  } catch {
    return "";
  }
}

// ── Context builder ──

async function getContext(
  userMessage: string | undefined,
  deepResearch: boolean,
  tavilyApiKey?: string,
): Promise<string> {
  try {
    const limit = deepResearch ? 20 : 10;
    const contentLen = deepResearch ? 300 : 150;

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

    let result = unique
      .map((c) => `${c.app_name} - ${c.window_title}: ${c.content.slice(0, contentLen)}`)
      .join("\n\n");

    // Deep Research: web search
    if (deepResearch && userMessage) {
      let webResults = "";
      if (tavilyApiKey) {
        webResults = await tavilySearch(userMessage, tavilyApiKey);
      } else {
        webResults = await duckDuckGoSearch(userMessage);
      }
      if (webResults) {
        result += "\n\nAdditional information:\n" + webResults;
      }
    }

    return result;
  } catch {
    return "";
  }
}

// ── Streaming: Anthropic SDK ──

async function streamAnthropic(
  apiKey: string,
  systemPrompt: string,
  history: Message[],
  userMessage: string,
  maxTokens: number,
  onChunk: (full: string) => void,
  signal: AbortSignal,
): Promise<string> {
  const client = new Anthropic({
    apiKey,
    dangerouslyAllowBrowser: true,
  });

  const stream = client.messages.stream(
    {
      model: "claude-sonnet-4-20250514",
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [
        ...history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
        { role: "user" as const, content: userMessage },
      ],
    },
    { signal },
  );

  let full = "";
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      full += event.delta.text;
      onChunk(full);
    }
  }
  return full;
}

// ── Streaming: OpenAI SDK ──

async function streamOpenAI(
  apiKey: string,
  systemPrompt: string,
  history: Message[],
  userMessage: string,
  maxTokens: number,
  onChunk: (full: string) => void,
  signal: AbortSignal,
): Promise<string> {
  const client = new OpenAI({
    apiKey,
    dangerouslyAllowBrowser: true,
  });

  const stream = await client.chat.completions.create(
    {
      model: "gpt-4o",
      max_tokens: maxTokens,
      stream: true,
      messages: [
        { role: "system", content: systemPrompt },
        ...history.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
        { role: "user", content: userMessage },
      ],
    },
    { signal },
  );

  let full = "";
  for await (const chunk of stream) {
    const delta = chunk.choices?.[0]?.delta?.content;
    if (delta) {
      full += delta;
      onChunk(full);
    }
  }
  return full;
}

// ── Streaming: Gemini (raw fetch, no SDK) ──

async function streamGemini(
  apiKey: string,
  systemPrompt: string,
  history: Message[],
  userMessage: string,
  maxTokens: number,
  deepResearch: boolean,
  onChunk: (full: string) => void,
  signal: AbortSignal,
): Promise<string> {
  const geminiContents = [];
  for (const m of history) {
    geminiContents.push({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    });
  }
  geminiContents.push({ role: "user", parts: [{ text: userMessage }] });

  const requestBody: Record<string, unknown> = {
    contents: geminiContents,
    generationConfig: { maxOutputTokens: maxTokens },
  };
  if (systemPrompt) {
    requestBody.systemInstruction = { parts: [{ text: systemPrompt }] };
  }
  if (deepResearch) {
    requestBody.tools = [{ googleSearch: {} }];
  }

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
      signal,
    },
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    let errMsg = `Gemini API error: ${resp.status}`;
    try {
      const errJson = JSON.parse(errText);
      errMsg = errJson?.error?.message || errMsg;
    } catch {
      /* use default */
    }
    throw new Error(errMsg);
  }

  const data = await resp.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    const blockReason = data?.candidates?.[0]?.finishReason;
    throw new Error(`Gemini returned no text. Finish reason: ${blockReason || "unknown"}`);
  }
  onChunk(text);
  return text;
}

// ── Hook ──

export function useChat({
  messages,
  onMessagesChange,
  onTitleChange,
  deepResearch = false,
  tavilyApiKey,
}: UseChatOptions): UseChatReturn {
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const streamingRef = useRef("");
  const [chatSettings, setChatSettings] = useState<ChatSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Load API keys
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

      if (!chatSettings) {
        setError("No API key configured. Go to Settings to add your key.");
        return;
      }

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
        const context = await getContext(text, deepResearch, tavilyApiKey);
        const systemPrompt = buildSystemPrompt(context, deepResearch);
        const maxTokens = deepResearch ? 4096 : 2048;

        const onChunk = (full: string) => {
          setStreamingContent(full);
          streamingRef.current = full;
        };

        let rawResponse: string;

        if (chatSettings.provider === "anthropic") {
          rawResponse = await streamAnthropic(
            chatSettings.apiKey,
            systemPrompt,
            messages,
            text,
            maxTokens,
            onChunk,
            abortController.signal,
          );
        } else if (chatSettings.provider === "google") {
          rawResponse = await streamGemini(
            chatSettings.apiKey,
            systemPrompt,
            messages,
            text,
            maxTokens,
            deepResearch,
            onChunk,
            abortController.signal,
          );
        } else {
          rawResponse = await streamOpenAI(
            chatSettings.apiKey,
            systemPrompt,
            messages,
            text,
            maxTokens,
            onChunk,
            abortController.signal,
          );
        }

        const response = cleanResponse(rawResponse);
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
    [chatSettings, messages, onMessagesChange, onTitleChange, loading, deepResearch, tavilyApiKey],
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
