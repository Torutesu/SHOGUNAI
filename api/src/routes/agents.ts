import { Hono } from "hono";
import { supabaseAdmin } from "../lib/supabase.js";
import { executeAgentWithTools } from "../services/agent-executor.js";
import type { AppVariables } from "../lib/types.js";

const agents = new Hono<{ Variables: AppVariables }>();

// GET /agents — List all agents
agents.get("/", async (c) => {
  const user = c.get("user");

  const { data, error } = await supabaseAdmin
    .from("agents")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ agents: data });
});

// POST /agents — Create a new agent
agents.post("/", async (c) => {
  const user = c.get("user");
  const body = await c.req.json<{
    name: string;
    description?: string;
    instructions: string;
    schedule?: string;
    tools?: string[];
  }>();

  const { data, error } = await supabaseAdmin
    .from("agents")
    .insert({
      user_id: user.id,
      name: body.name,
      description: body.description || "",
      instructions: body.instructions,
      schedule: body.schedule || null,
      tools: body.tools || [],
    })
    .select()
    .single();

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ agent: data }, 201);
});

// PUT /agents/:id — Update agent
agents.put("/:id", async (c) => {
  const user = c.get("user");
  const agentId = c.req.param("id");
  const body = await c.req.json();

  const { data, error } = await supabaseAdmin
    .from("agents")
    .update({
      ...body,
      updated_at: new Date().toISOString(),
    })
    .eq("id", agentId)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ agent: data });
});

// DELETE /agents/:id
agents.delete("/:id", async (c) => {
  const user = c.get("user");
  const agentId = c.req.param("id");

  const { error } = await supabaseAdmin
    .from("agents")
    .delete()
    .eq("id", agentId)
    .eq("user_id", user.id);

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ deleted: true });
});

// POST /agents/:id/run — Manually trigger an agent run
agents.post("/:id/run", async (c) => {
  const user = c.get("user");
  const agentId = c.req.param("id");

  // Get agent
  const { data: agent } = await supabaseAdmin
    .from("agents")
    .select("*")
    .eq("id", agentId)
    .eq("user_id", user.id)
    .single();

  if (!agent) return c.json({ error: "Agent not found" }, 404);

  // Create run record
  const { data: run } = await supabaseAdmin
    .from("agent_runs")
    .insert({
      agent_id: agentId,
      user_id: user.id,
      status: "running",
      started_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (!run) return c.json({ error: "Failed to create run" }, 500);

  // Execute agent with real tool calling
  executeAgentWithTools(user.id, {
    id: agent.id,
    user_id: agent.user_id,
    name: agent.name,
    instructions: agent.instructions,
    tools: agent.tools as string[],
  }, run.id).catch(console.error);

  return c.json({ run_id: run.id, status: "running" });
});

// GET /agents/runs — Get recent agent runs
agents.get("/runs", async (c) => {
  const user = c.get("user");
  const limit = parseInt(c.req.query("limit") || "20");

  const { data, error } = await supabaseAdmin
    .from("agent_runs")
    .select("*, agents(name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ runs: data });
});

// GET /agents/runs/:id — Get a specific run
agents.get("/runs/:id", async (c) => {
  const user = c.get("user");
  const runId = c.req.param("id");

  const { data, error } = await supabaseAdmin
    .from("agent_runs")
    .select("*, agents(name)")
    .eq("id", runId)
    .eq("user_id", user.id)
    .single();

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ run: data });
});

export default agents;
