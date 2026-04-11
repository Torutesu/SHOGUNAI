import type { Message } from "./useChat";

// ── Provider interface ──

export interface ProviderRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
}

export interface Provider {
  buildRequest: (
    systemPrompt: string,
    messages: Message[],
    apiKey: string,
    model: string,
    maxTokens: number,
  ) => ProviderRequest;
  extractDelta: (parsed: unknown) => string;
}

// ── Provider definitions ──

export const providers: Record<string, Provider> = {
  anthropic: {
    buildRequest(systemPrompt, messages, apiKey, model, maxTokens) {
      return {
        url: "https://api.anthropic.com/v1/messages",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          stream: true,
          system: systemPrompt,
          messages: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      };
    },
    extractDelta(parsed: unknown) {
      const e = parsed as { type?: string; delta?: { text?: string } };
      if (e.type === "content_block_delta" && e.delta?.text) return e.delta.text;
      return "";
    },
  },

  openai: {
    buildRequest(systemPrompt, messages, apiKey, model, maxTokens) {
      return {
        url: "https://api.openai.com/v1/chat/completions",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          stream: true,
          messages: [
            { role: "system", content: systemPrompt },
            ...messages.map((m) => ({ role: m.role, content: m.content })),
          ],
        }),
      };
    },
    extractDelta(parsed: unknown) {
      const e = parsed as { choices?: Array<{ delta?: { content?: string } }> };
      return e.choices?.[0]?.delta?.content ?? "";
    },
  },

  google: {
    buildRequest(systemPrompt, messages, apiKey, model, maxTokens) {
      const geminiContents = messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

      const requestBody: Record<string, unknown> = {
        contents: geminiContents,
        generationConfig: { maxOutputTokens: maxTokens },
      };
      if (systemPrompt) {
        requestBody.systemInstruction = { parts: [{ text: systemPrompt }] };
      }

      return {
        url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?key=${apiKey}&alt=sse`,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      };
    },
    extractDelta(parsed: unknown) {
      const e = parsed as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return e.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    },
  },
};

// ── Default models ──

export const defaultModels: Record<string, string> = {
  anthropic: "claude-sonnet-4-20250514",
  openai: "gpt-4o",
  google: "gemini-2.0-flash",
};

// ── Common SSE streaming ──

export async function* streamSSE(
  provider: Provider,
  systemPrompt: string,
  messages: Message[],
  apiKey: string,
  model: string,
  maxTokens: number,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const { url, ...init } = provider.buildRequest(
    systemPrompt,
    messages,
    apiKey,
    model,
    maxTokens,
  );

  const res = await fetch(url, { ...init, signal });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    let errMsg = `API error: ${res.status}`;
    try {
      const errJson = JSON.parse(errText);
      errMsg = errJson?.error?.message || errMsg;
    } catch {
      /* use default */
    }
    throw new Error(errMsg);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("No response body");

  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data: ") || line.includes("[DONE]")) continue;
      try {
        const delta = provider.extractDelta(JSON.parse(line.slice(6)));
        if (delta) yield delta;
      } catch {
        /* skip malformed events */
      }
    }
  }
}

// ── Deep Research: Gemini with Google Search Grounding ──

export async function* deepResearch(
  query: string,
  history: Message[],
  context: string,
  geminiApiKey: string,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const systemPrompt = `You are SHOGUNAI, a work assistant with screen context access. Act as a knowledgeable colleague.

Rules: No # ## headings. No ** bold. No emoji. Plain text only. Use - for lists. Match user's language. Never mention AI, timestamps, or technical details. Be direct and actionable.

[Deep Research Mode]
This is a thorough research request. Your response should be significantly longer and more detailed than a normal answer.

What makes this different from a normal response:
- Write 800-2000 words minimum. Cover the topic exhaustively.
- Include background context, current state, and future implications.
- Weave web search results into your analysis naturally.
- Break your response into clear sections using plain text section titles (no # symbols).
- Provide specific data points, comparisons, and analysis.
- End with actionable recommendations numbered 1, 2, 3.
- Cross-reference what you know from the user's screen activity with any external information.

This should feel like reading a well-researched briefing document, not a chat reply.

Context:
${context}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:streamGenerateContent?key=${geminiApiKey}&alt=sse`;

  const geminiContents = [
    ...history.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    })),
    { role: "user", parts: [{ text: query }] },
  ];

  const body = {
    contents: geminiContents,
    systemInstruction: { parts: [{ text: systemPrompt }] },
    tools: [{ google_search: {} }],
    generationConfig: {
      maxOutputTokens: 4096,
      temperature: 1,
    },
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    let errMsg = `Gemini API error: ${res.status}`;
    try {
      const errJson = JSON.parse(errText);
      errMsg = errJson?.error?.message || errMsg;
    } catch {
      /* use default */
    }
    throw new Error(errMsg);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("No response body");

  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data: ") || line.includes("[DONE]")) continue;
      try {
        const parsed = JSON.parse(line.slice(6)) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
            groundingMetadata?: {
              groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
            };
          }>;
        };

        const text = parsed.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        if (text) yield text;

        // Grounding sources are emitted at the end — could be captured here
        // if needed in the future via groundingMetadata
      } catch {
        /* skip malformed events */
      }
    }
  }
}
