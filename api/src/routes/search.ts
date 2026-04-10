import { Hono } from "hono";
import { supabaseAdmin } from "../lib/supabase.js";
import { generateEmbedding } from "../lib/embedding.js";
import type { AppVariables } from "../lib/types.js";

const search = new Hono<{ Variables: AppVariables }>();

// GET /search?q=...&mode=semantic|text&limit=20&offset=0
search.get("/", async (c) => {
  const user = c.get("user");
  const q = c.req.query("q") || "";
  const mode = c.req.query("mode") || "semantic";
  const limit = parseInt(c.req.query("limit") || "20");
  const offset = parseInt(c.req.query("offset") || "0");
  const app = c.req.query("app");

  if (!q.trim()) {
    // Return recent captures
    let query = supabaseAdmin
      .from("captures")
      .select("id, app_name, window_title, content, captured_at")
      .eq("user_id", user.id)
      .order("captured_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (app) query = query.eq("app_name", app);

    const { data, error } = await query;
    if (error) return c.json({ error: error.message }, 500);
    return c.json({ results: data, mode: "recent" });
  }

  if (mode === "semantic") {
    try {
      const embedding = await generateEmbedding(q);
      const { data, error } = await supabaseAdmin.rpc(
        "search_captures_semantic",
        {
          p_user_id: user.id,
          p_embedding: JSON.stringify(embedding),
          p_limit: limit,
          p_threshold: 0.5,
        },
      );

      if (error) throw error;
      return c.json({ results: data, mode: "semantic" });
    } catch {
      // Fallback to text search
      console.error("Semantic search failed, falling back to text");
    }
  }

  // Text search fallback
  const { data, error } = await supabaseAdmin
    .from("captures")
    .select("id, app_name, window_title, content, captured_at")
    .eq("user_id", user.id)
    .ilike("content", `%${q}%`)
    .order("captured_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ results: data, mode: "text" });
});

// GET /search/apps — List distinct apps for the user
search.get("/apps", async (c) => {
  const user = c.get("user");

  const { data, error } = await supabaseAdmin
    .from("captures")
    .select("app_name")
    .eq("user_id", user.id);

  if (error) return c.json({ error: error.message }, 500);

  const apps = [...new Set(data?.map((d) => d.app_name) || [])].sort();
  return c.json({ apps });
});

export default search;
