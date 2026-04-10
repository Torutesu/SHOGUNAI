import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { supabaseAdmin } from "./supabase.js";

export type Provider = "anthropic" | "openai" | "google";

interface LLMResponse {
  content: string;
  tokens_used: number;
}

// Get user's API key for a provider
async function getUserApiKey(
  userId: string,
  provider: Provider,
): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("api_keys")
    .select("encrypted_key")
    .eq("user_id", userId)
    .eq("provider", provider)
    .eq("enabled", true)
    .single();

  // In production: decrypt with AES-256
  // For now: stored as-is (encrypt before launch)
  return data?.encrypted_key || null;
}

// Route LLM calls through user's own API key
export async function callLLM(
  userId: string,
  provider: Provider,
  systemPrompt: string,
  userMessage: string,
): Promise<LLMResponse> {
  const apiKey = await getUserApiKey(userId, provider);
  if (!apiKey) {
    throw new Error(`No API key configured for provider: ${provider}`);
  }

  switch (provider) {
    case "anthropic":
      return callAnthropic(apiKey, systemPrompt, userMessage);
    case "openai":
      return callOpenAI(apiKey, systemPrompt, userMessage);
    case "google":
      return callGoogle(apiKey, systemPrompt, userMessage);
    default:
      throw new Error(`Unsupported provider: ${provider}`);
  }
}

// Auto-select the best available provider for a user
export async function callLLMAuto(
  userId: string,
  systemPrompt: string,
  userMessage: string,
): Promise<LLMResponse> {
  const preferredOrder: Provider[] = ["anthropic", "openai", "google"];

  for (const provider of preferredOrder) {
    const apiKey = await getUserApiKey(userId, provider);
    if (apiKey) {
      return callLLM(userId, provider, systemPrompt, userMessage);
    }
  }

  throw new Error("No API keys configured. Add a key in Settings → API Keys.");
}

async function callAnthropic(
  apiKey: string,
  systemPrompt: string,
  userMessage: string,
): Promise<LLMResponse> {
  const client = new Anthropic({ apiKey });
  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    system: systemPrompt,
    messages: [{ role: "user", content: userMessage }],
  });

  const content =
    response.content[0].type === "text" ? response.content[0].text : "";

  return {
    content,
    tokens_used:
      (response.usage.input_tokens || 0) +
      (response.usage.output_tokens || 0),
  };
}

async function callOpenAI(
  apiKey: string,
  systemPrompt: string,
  userMessage: string,
): Promise<LLMResponse> {
  const client = new OpenAI({ apiKey });
  const response = await client.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    max_tokens: 4096,
  });

  return {
    content: response.choices[0]?.message?.content || "",
    tokens_used: response.usage?.total_tokens || 0,
  };
}

async function callGoogle(
  _apiKey: string,
  _systemPrompt: string,
  _userMessage: string,
): Promise<LLMResponse> {
  // TODO: Implement Google Gemini API call
  throw new Error("Google Gemini integration coming soon");
}
