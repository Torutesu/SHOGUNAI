import { Hono } from "hono";
import { supabaseAdmin } from "../lib/supabase.js";
import type { AppVariables } from "../lib/types.js";

const routines = new Hono<{ Variables: AppVariables }>();

// Default presets seeded when a user has no routines yet
const DEFAULT_PRESETS = [
  {
    name: "Morning Briefing",
    description:
      "Summarise overnight emails, calendar, and top priorities for the day.",
    schedule: "0 7 * * *",
    is_preset: true,
    preset_key: "morning_briefing",
    enabled: false,
  },
  {
    name: "End-of-Day Digest",
    description:
      "Recap what you accomplished today and surface anything left unfinished.",
    schedule: "0 18 * * *",
    is_preset: true,
    preset_key: "eod_digest",
    enabled: false,
  },
];

// GET /routines — List user's routines (seed presets if none exist)
routines.get("/", async (c) => {
  const user = c.get("user");

  const { data, error } = await supabaseAdmin
    .from("routines")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return c.json({ error: error.message }, 500);

  // If the user has no routines yet, seed the default presets
  if (!data || data.length === 0) {
    const presets = DEFAULT_PRESETS.map((p) => ({ ...p, user_id: user.id }));

    const { data: seeded, error: seedErr } = await supabaseAdmin
      .from("routines")
      .insert(presets)
      .select();

    if (seedErr) return c.json({ error: seedErr.message }, 500);
    return c.json({ routines: seeded });
  }

  return c.json({ routines: data });
});

// POST /routines — Create a routine
routines.post("/", async (c) => {
  const user = c.get("user");
  const body = await c.req.json<{
    name: string;
    description?: string;
    schedule: string;
    is_preset?: boolean;
    preset_key?: string;
    enabled?: boolean;
  }>();

  const { data, error } = await supabaseAdmin
    .from("routines")
    .insert({
      user_id: user.id,
      name: body.name,
      description: body.description || null,
      schedule: body.schedule,
      is_preset: body.is_preset ?? false,
      preset_key: body.preset_key || null,
      enabled: body.enabled ?? true,
    })
    .select()
    .single();

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ routine: data }, 201);
});

// PUT /routines/:id — Update a routine
routines.put("/:id", async (c) => {
  const user = c.get("user");
  const routineId = c.req.param("id");
  const body = await c.req.json();

  const { data, error } = await supabaseAdmin
    .from("routines")
    .update({
      ...body,
      updated_at: new Date().toISOString(),
    })
    .eq("id", routineId)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ routine: data });
});

// DELETE /routines/:id — Delete a routine
routines.delete("/:id", async (c) => {
  const user = c.get("user");
  const routineId = c.req.param("id");

  const { error } = await supabaseAdmin
    .from("routines")
    .delete()
    .eq("id", routineId)
    .eq("user_id", user.id);

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ deleted: true });
});

// POST /routines/:id/run — Manually trigger a routine
routines.post("/:id/run", async (c) => {
  const user = c.get("user");
  const routineId = c.req.param("id");

  // Fetch the routine
  const { data: routine, error: fetchErr } = await supabaseAdmin
    .from("routines")
    .select("*")
    .eq("id", routineId)
    .eq("user_id", user.id)
    .single();

  if (fetchErr || !routine) return c.json({ error: "Routine not found" }, 404);

  // Mark last_run_at
  await supabaseAdmin
    .from("routines")
    .update({ last_run_at: new Date().toISOString() })
    .eq("id", routineId)
    .eq("user_id", user.id);

  // TODO: dispatch routine execution via scheduler / agent-executor
  return c.json({ routine_id: routineId, status: "triggered" });
});

export default routines;
