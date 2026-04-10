import { Hono } from "hono";
import { supabaseAdmin } from "../lib/supabase.js";

const waitlist = new Hono();

// POST /waitlist — Public endpoint, no auth
waitlist.post("/", async (c) => {
  const { email } = await c.req.json<{ email: string }>();

  if (!email || !email.includes("@")) {
    return c.json({ error: "Invalid email" }, 400);
  }

  const { error } = await supabaseAdmin
    .from("waitlist")
    .upsert({ email, source: "website" }, { onConflict: "email" });

  if (error) {
    return c.json({ error: error.message }, 500);
  }

  return c.json({ success: true });
});

// GET /waitlist/count — Public
waitlist.get("/count", async (c) => {
  const { count } = await supabaseAdmin
    .from("waitlist")
    .select("*", { count: "exact", head: true });

  return c.json({ count: count || 0 });
});

export default waitlist;
