import { Hono } from "hono";
import { supabaseAdmin } from "../lib/supabase.js";
import { generateEmbeddingBatch } from "../lib/embedding.js";
import type { AppVariables } from "../lib/types.js";

const sync = new Hono<{ Variables: AppVariables }>();

interface SyncCapture {
  local_id: number;
  app_name: string;
  window_title: string;
  content: string;
  captured_at: string;
}

// POST /sync/push — Push new captures from desktop
sync.post("/push", async (c) => {
  const user = c.get("user");
  const { device_id, captures } = await c.req.json<{
    device_id: string;
    captures: SyncCapture[];
  }>();

  if (!captures.length) {
    return c.json({ synced: 0 });
  }

  // Generate embeddings in batch
  const texts = captures.map(
    (cap) => `${cap.app_name} ${cap.window_title} ${cap.content}`,
  );

  let embeddings: number[][] = [];
  try {
    // Use system key for embedding (not BYOK — small cost, better UX)
    embeddings = await generateEmbeddingBatch(texts);
  } catch (e) {
    // Continue without embeddings — text search still works
    console.error("Embedding generation failed:", e);
    embeddings = captures.map(() => []);
  }

  // Upsert captures
  const rows = captures.map((cap, i) => ({
    user_id: user.id,
    local_id: cap.local_id,
    app_name: cap.app_name,
    window_title: cap.window_title,
    content: cap.content,
    captured_at: cap.captured_at,
    embedding: embeddings[i]?.length ? JSON.stringify(embeddings[i]) : null,
  }));

  const { error } = await supabaseAdmin
    .from("captures")
    .upsert(rows, { onConflict: "user_id,local_id" });

  if (error) {
    return c.json({ error: error.message }, 500);
  }

  // Update sync cursor
  const maxLocalId = Math.max(...captures.map((c) => c.local_id));
  await supabaseAdmin.from("sync_cursors").upsert(
    {
      user_id: user.id,
      device_id,
      last_synced_local_id: maxLocalId,
      last_synced_at: new Date().toISOString(),
    },
    { onConflict: "user_id,device_id" },
  );

  return c.json({ synced: captures.length, last_local_id: maxLocalId });
});

// GET /sync/cursor — Get last synced position
sync.get("/cursor", async (c) => {
  const user = c.get("user");
  const deviceId = c.req.query("device_id") || "default";

  const { data } = await supabaseAdmin
    .from("sync_cursors")
    .select("last_synced_local_id, last_synced_at")
    .eq("user_id", user.id)
    .eq("device_id", deviceId)
    .single();

  return c.json({
    last_synced_local_id: data?.last_synced_local_id || 0,
    last_synced_at: data?.last_synced_at || null,
  });
});

export default sync;
