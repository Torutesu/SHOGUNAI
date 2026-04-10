import { Hono } from "hono";
import { supabaseAdmin } from "../lib/supabase.js";
import { callLLMAuto } from "../lib/byok.js";
import type { AppVariables } from "../lib/types.js";
import crypto from "crypto";

const digest = new Hono<{ Variables: AppVariables }>();

// GET /digest/today — Get or generate today's digest
digest.get("/today", async (c) => {
  const user = c.get("user");
  const today = new Date().toISOString().split("T")[0];

  // Check if already generated
  const { data: existing } = await supabaseAdmin
    .from("digests")
    .select("*")
    .eq("user_id", user.id)
    .eq("date", today)
    .single();

  if (existing) {
    return c.json({ digest: existing });
  }

  // Generate new digest
  const generated = await generateDigest(user.id, today);
  return c.json({ digest: generated });
});

// GET /digest/history — Get past digests
digest.get("/history", async (c) => {
  const user = c.get("user");
  const limit = parseInt(c.req.query("limit") || "7");

  const { data, error } = await supabaseAdmin
    .from("digests")
    .select("*")
    .eq("user_id", user.id)
    .order("date", { ascending: false })
    .limit(limit);

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ digests: data });
});

// GET /digest/share/:token — Public shareable digest
digest.get("/share/:token", async (c) => {
  const token = c.req.param("token");

  const { data, error } = await supabaseAdmin
    .from("digests")
    .select("summary, highlights, agent_activity, date")
    .eq("share_token", token)
    .single();

  if (error || !data) return c.json({ error: "Digest not found" }, 404);
  return c.json({ digest: data });
});

// POST /digest/generate — Force regenerate today's digest
digest.post("/generate", async (c) => {
  const user = c.get("user");
  const today = new Date().toISOString().split("T")[0];

  const generated = await generateDigest(user.id, today);
  return c.json({ digest: generated });
});

async function generateDigest(userId: string, date: string) {
  // Get yesterday's captures
  const yesterday = new Date(date);
  yesterday.setDate(yesterday.getDate() - 1);
  const startOfDay = yesterday.toISOString().split("T")[0] + "T00:00:00Z";
  const endOfDay = yesterday.toISOString().split("T")[0] + "T23:59:59Z";

  const { data: captures } = await supabaseAdmin
    .from("captures")
    .select("app_name, window_title, content, captured_at")
    .eq("user_id", userId)
    .gte("captured_at", startOfDay)
    .lte("captured_at", endOfDay)
    .order("captured_at", { ascending: true });

  // Get agent runs from yesterday
  const { data: agentRuns } = await supabaseAdmin
    .from("agent_runs")
    .select("*, agents(name)")
    .eq("user_id", userId)
    .gte("created_at", startOfDay)
    .lte("created_at", endOfDay);

  const captureContext = (captures || [])
    .map(
      (c) =>
        `[${c.captured_at}] ${c.app_name}: ${c.window_title}\n${c.content.slice(0, 300)}`,
    )
    .join("\n---\n");

  const agentContext = (agentRuns || [])
    .map(
      (r) =>
        `Agent "${(r as Record<string, unknown>).agents ? ((r as Record<string, Record<string, string>>).agents).name : "Unknown"}": ${r.status} — ${r.output_summary || "No output"}`,
    )
    .join("\n");

  const systemPrompt = `You are SHOGUN's Morning Digest generator.
Create a concise, actionable daily briefing from the user's work activity.

Format your response as JSON:
{
  "summary": "2-3 sentence overview of the day",
  "highlights": [
    {"category": "meeting|code|communication|research|other", "title": "...", "detail": "..."}
  ],
  "key_decisions": ["Decision that was made or discussed"],
  "action_items": ["Thing that needs follow-up"],
  "time_breakdown": {"app_name": minutes_approximate}
}

Be concise. Focus on what matters. Skip trivial screen changes.`;

  const userMessage = `Generate my morning digest for ${yesterday.toISOString().split("T")[0]}.

Work activity (${(captures || []).length} captures):
${captureContext || "No captures recorded."}

Agent activity:
${agentContext || "No agent runs."}`;

  let summary = "No activity to summarize.";
  let highlights = null;
  let agentActivity = null;

  if (captures?.length) {
    try {
      const result = await callLLMAuto(userId, systemPrompt, userMessage);
      const parsed = JSON.parse(result.content);
      summary = parsed.summary || summary;
      highlights = parsed;
      agentActivity =
        agentRuns?.map((r) => ({
          agent: (r as Record<string, unknown>).agents
            ? ((r as Record<string, Record<string, string>>).agents).name
            : "Unknown",
          status: r.status,
          summary: r.output_summary,
        })) || null;
    } catch (e) {
      console.error("Digest generation failed:", e);
    }
  }

  const shareToken = crypto.randomBytes(16).toString("hex");

  const { data, error } = await supabaseAdmin
    .from("digests")
    .upsert(
      {
        user_id: userId,
        date,
        summary,
        highlights,
        agent_activity: agentActivity,
        share_token: shareToken,
      },
      { onConflict: "user_id,date" },
    )
    .select()
    .single();

  if (error) throw error;
  return data;
}

export { generateDigest };
export default digest;
