import { Hono } from "hono";
import { supabaseAdmin } from "../lib/supabase.js";
import type { AppVariables } from "../lib/types.js";

const memory = new Hono<{ Variables: AppVariables }>();

// GET /memory/stats — Aggregate memory statistics
memory.get("/stats", async (c) => {
  const user = c.get("user");

  // Total captures (memories)
  const { count: totalMemories } = await supabaseAdmin
    .from("captures")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id);

  // People count
  const { count: peopleCount } = await supabaseAdmin
    .from("knowledge_nodes")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("type", "person");

  // Projects count
  const { count: projectsCount } = await supabaseAdmin
    .from("knowledge_nodes")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("type", "project");

  // Last captured timestamp
  const { data: lastCapture } = await supabaseAdmin
    .from("captures")
    .select("captured_at")
    .eq("user_id", user.id)
    .order("captured_at", { ascending: false })
    .limit(1)
    .single();

  return c.json({
    total_memories: totalMemories ?? 0,
    people_count: peopleCount ?? 0,
    projects_count: projectsCount ?? 0,
    last_captured_at: lastCapture?.captured_at ?? null,
  });
});

// GET /memory/graph — Knowledge graph (nodes + edges)
memory.get("/graph", async (c) => {
  const user = c.get("user");

  // Pro-only check: verify subscription status
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("subscription_status")
    .eq("id", user.id)
    .single();

  if (
    !profile ||
    (profile.subscription_status !== "active" &&
      profile.subscription_status !== "trial")
  ) {
    return c.json(
      { error: "Knowledge graph requires an active subscription" },
      403,
    );
  }

  const { data: nodes, error: nodesErr } = await supabaseAdmin
    .from("knowledge_nodes")
    .select("*")
    .eq("user_id", user.id)
    .order("mention_count", { ascending: false })
    .limit(200);

  if (nodesErr) return c.json({ error: nodesErr.message }, 500);

  const nodeIds = (nodes ?? []).map((n: { id: string }) => n.id);

  let edges: unknown[] = [];
  if (nodeIds.length > 0) {
    const { data: edgeData, error: edgesErr } = await supabaseAdmin
      .from("knowledge_edges")
      .select("*")
      .eq("user_id", user.id)
      .in("source_id", nodeIds);

    if (edgesErr) return c.json({ error: edgesErr.message }, 500);
    edges = edgeData ?? [];
  }

  return c.json({ nodes: nodes ?? [], edges });
});

// GET /memory/feed — Timeline feed of captures + knowledge events
memory.get("/feed", async (c) => {
  const user = c.get("user");
  const typeFilter = c.req.query("type"); // people | projects | tasks | documents
  const limit = Math.min(parseInt(c.req.query("limit") || "50"), 100);
  const offset = parseInt(c.req.query("offset") || "0");

  // If a knowledge-node type filter is requested, return filtered nodes
  if (typeFilter) {
    const knowledgeType = typeFilter === "people" ? "person" : typeFilter === "projects" ? "project" : typeFilter === "tasks" ? "task" : typeFilter === "documents" ? "document" : null;

    if (!knowledgeType) {
      return c.json(
        { error: "Invalid type. Use: people, projects, tasks, documents" },
        400,
      );
    }

    const { data: nodes, error } = await supabaseAdmin
      .from("knowledge_nodes")
      .select("*")
      .eq("user_id", user.id)
      .eq("type", knowledgeType)
      .order("last_seen_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) return c.json({ error: error.message }, 500);

    const feed = (nodes ?? []).map(
      (n: {
        id: string;
        type: string;
        name: string;
        metadata: unknown;
        mention_count: number;
        last_seen_at: string;
      }) => ({
        id: n.id,
        kind: "knowledge_node" as const,
        type: n.type,
        name: n.name,
        metadata: n.metadata,
        mention_count: n.mention_count,
        timestamp: n.last_seen_at,
      }),
    );

    return c.json({ feed });
  }

  // Unfiltered: merge recent captures and knowledge events
  const [capturesRes, nodesRes] = await Promise.all([
    supabaseAdmin
      .from("captures")
      .select("id, app_name, window_title, captured_at")
      .eq("user_id", user.id)
      .order("captured_at", { ascending: false })
      .range(offset, offset + limit - 1),
    supabaseAdmin
      .from("knowledge_nodes")
      .select("id, type, name, mention_count, last_seen_at")
      .eq("user_id", user.id)
      .order("last_seen_at", { ascending: false })
      .range(offset, offset + limit - 1),
  ]);

  if (capturesRes.error) return c.json({ error: capturesRes.error.message }, 500);
  if (nodesRes.error) return c.json({ error: nodesRes.error.message }, 500);

  const captureFeed = (capturesRes.data ?? []).map(
    (cap: {
      id: string;
      app_name: string;
      window_title: string;
      captured_at: string;
    }) => ({
      id: cap.id,
      kind: "capture" as const,
      app_name: cap.app_name,
      window_title: cap.window_title,
      timestamp: cap.captured_at,
    }),
  );

  const nodeFeed = (nodesRes.data ?? []).map(
    (n: {
      id: string;
      type: string;
      name: string;
      mention_count: number;
      last_seen_at: string;
    }) => ({
      id: n.id,
      kind: "knowledge_node" as const,
      type: n.type,
      name: n.name,
      mention_count: n.mention_count,
      timestamp: n.last_seen_at,
    }),
  );

  // Merge and sort by timestamp descending
  const feed = [...captureFeed, ...nodeFeed]
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    )
    .slice(0, limit);

  return c.json({ feed });
});

export default memory;
