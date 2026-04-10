import { CronExpressionParser } from "cron-parser";
import { supabaseAdmin } from "../lib/supabase.js";
import { executeAgentWithTools } from "./agent-executor.js";
import { generateDigest } from "../routes/digest.js";

// Agent scheduler — checks for due agents every minute
export function startScheduler() {
  console.log("[Scheduler] Started");

  // Check agent schedules every 60 seconds
  setInterval(async () => {
    await runDueAgents();
  }, 60_000);

  // Generate morning digests at 6 AM (check every 15 min)
  setInterval(async () => {
    const hour = new Date().getUTCHour();
    // ~6 AM UTC-ish window (users should configure their timezone later)
    if (hour >= 5 && hour <= 7) {
      await generateMorningDigests();
    }
  }, 15 * 60_000);
}

async function runDueAgents() {
  const now = new Date();

  // Get all enabled agents with schedules
  const { data: agents } = await supabaseAdmin
    .from("agents")
    .select("*, profiles(subscription_status)")
    .eq("enabled", true)
    .not("schedule", "is", null);

  if (!agents?.length) return;

  for (const agent of agents) {
    // Skip if user subscription is inactive
    const profile = agent.profiles as Record<string, string> | null;
    if (
      profile?.subscription_status !== "active" &&
      profile?.subscription_status !== "trial"
    ) {
      continue;
    }

    try {
      const cron = CronExpressionParser.parse(agent.schedule as string);
      const prev = cron.prev().toDate();
      const diffMs = now.getTime() - prev.getTime();

      // If the cron was due within the last 90 seconds, run it
      if (diffMs < 90_000 && diffMs >= 0) {
        // Check if already run in this window
        const { data: recentRun } = await supabaseAdmin
          .from("agent_runs")
          .select("id")
          .eq("agent_id", agent.id)
          .gte("created_at", new Date(now.getTime() - 120_000).toISOString())
          .limit(1);

        if (recentRun?.length) continue; // Already ran

        console.log(`[Scheduler] Running agent: ${agent.name} (${agent.id})`);

        const { data: run } = await supabaseAdmin
          .from("agent_runs")
          .insert({
            agent_id: agent.id,
            user_id: agent.user_id,
            status: "running",
            started_at: now.toISOString(),
          })
          .select()
          .single();

        if (run) {
          executeAgentWithTools(agent.user_id, {
            id: agent.id,
            user_id: agent.user_id,
            name: agent.name as string,
            instructions: agent.instructions as string,
            tools: agent.tools as string[],
          }, run.id).catch((e) =>
            console.error(`[Scheduler] Agent ${agent.name} failed:`, e),
          );
        }
      }
    } catch (e) {
      console.error(`[Scheduler] Invalid cron for agent ${agent.id}:`, e);
    }
  }
}

async function generateMorningDigests() {
  const today = new Date().toISOString().split("T")[0];

  // Find users who don't have today's digest yet
  const { data: users } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .in("subscription_status", ["active", "trial"]);

  if (!users?.length) return;

  for (const user of users) {
    const { data: existing } = await supabaseAdmin
      .from("digests")
      .select("id")
      .eq("user_id", user.id)
      .eq("date", today)
      .single();

    if (!existing) {
      try {
        await generateDigest(user.id, today);
        console.log(`[Scheduler] Generated digest for user ${user.id}`);
      } catch (e) {
        console.error(`[Scheduler] Digest failed for user ${user.id}:`, e);
      }
    }
  }
}

// Helper for Date
declare global {
  interface Date {
    getUTCHour(): number;
  }
}
Date.prototype.getUTCHour = function () {
  return this.getUTCHours();
};
