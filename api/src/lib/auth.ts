import { Context, Next } from "hono";
import { supabaseAdmin } from "./supabase.js";

export interface AuthUser {
  id: string;
  email: string;
}

// Middleware: verify Supabase JWT and attach user to context
export async function authMiddleware(c: Context, next: Next) {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return c.json({ error: "Missing authorization token" }, 401);
  }

  const token = authHeader.slice(7);

  const {
    data: { user },
    error,
  } = await supabaseAdmin.auth.getUser(token);

  if (error || !user) {
    return c.json({ error: "Invalid or expired token" }, 401);
  }

  // Check subscription status
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("subscription_status, trial_ends_at")
    .eq("id", user.id)
    .single();

  if (profile) {
    const isTrialExpired =
      profile.subscription_status === "trial" &&
      profile.trial_ends_at &&
      new Date(profile.trial_ends_at) < new Date();

    if (
      isTrialExpired ||
      profile.subscription_status === "expired" ||
      profile.subscription_status === "cancelled"
    ) {
      return c.json({ error: "Subscription inactive" }, 403);
    }
  }

  c.set("user", { id: user.id, email: user.email } as AuthUser);
  await next();
}
