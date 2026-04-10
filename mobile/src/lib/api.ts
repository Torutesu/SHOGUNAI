import { supabase } from "./supabase";

const API_URL = process.env.EXPO_PUBLIC_API_URL!;

async function getAuthHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session?.access_token || ""}`,
  };
}

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = await getAuthHeaders();
  const resp = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { ...headers, ...options?.headers },
  });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    throw new Error(body.error || `API error: ${resp.status}`);
  }
  return resp.json();
}

// Search
export async function searchCaptures(
  query: string,
  mode: "semantic" | "text" = "semantic",
  limit = 20,
  offset = 0,
) {
  return apiFetch<{
    results: Array<{
      id: number;
      app_name: string;
      window_title: string;
      content: string;
      captured_at: string;
      similarity?: number;
    }>;
    mode: string;
  }>(`/search?q=${encodeURIComponent(query)}&mode=${mode}&limit=${limit}&offset=${offset}`);
}

// Digest
export async function getTodayDigest() {
  return apiFetch<{
    digest: {
      id: string;
      date: string;
      summary: string;
      highlights: unknown;
      agent_activity: unknown;
      share_token: string;
    };
  }>("/digest/today");
}

export async function getDigestHistory(limit = 7) {
  return apiFetch<{
    digests: Array<{
      id: string;
      date: string;
      summary: string;
      share_token: string;
    }>;
  }>(`/digest/history?limit=${limit}`);
}

// Agents
export async function getAgents() {
  return apiFetch<{
    agents: Array<{
      id: string;
      name: string;
      description: string;
      instructions: string;
      schedule: string | null;
      tools: string[];
      enabled: boolean;
    }>;
  }>("/agents");
}

export async function getAgentRuns(limit = 20) {
  return apiFetch<{
    runs: Array<{
      id: string;
      agent_id: string;
      status: string;
      started_at: string;
      completed_at: string | null;
      output_summary: string | null;
      agents: { name: string };
    }>;
  }>(`/agents/runs?limit=${limit}`);
}

export async function triggerAgent(agentId: string) {
  return apiFetch<{ run_id: string; status: string }>(`/agents/${agentId}/run`, {
    method: "POST",
  });
}
