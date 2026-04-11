import { Hono } from "hono";
import { supabaseAdmin } from "../lib/supabase.js";
import type { AppVariables } from "../lib/types.js";

const integrations = new Hono<{ Variables: AppVariables }>();

// Supported services
const SERVICES = {
  gmail: {
    name: "Gmail",
    scopes: ["https://www.googleapis.com/auth/gmail.modify"],
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
  },
  calendar: {
    name: "Google Calendar",
    scopes: ["https://www.googleapis.com/auth/calendar"],
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
  },
  slack: {
    name: "Slack",
    scopes: ["channels:read", "chat:write", "users:read"],
    authUrl: "https://slack.com/oauth/v2/authorize",
  },
} as const;

type ServiceId = keyof typeof SERVICES;

// GET /auth/service/:id/status — Check if service is connected
integrations.get("/auth/service/:id/status", async (c) => {
  const user = c.get("user");
  const serviceId = c.req.param("id") as ServiceId;

  if (!SERVICES[serviceId]) {
    return c.json({ error: "Unknown service" }, 400);
  }

  const { data } = await supabaseAdmin
    .from("service_tokens")
    .select("id, expires_at")
    .eq("user_id", user.id)
    .eq("service", serviceId)
    .single();

  return c.json({
    connected: !!data,
    expired: data?.expires_at ? new Date(data.expires_at) < new Date() : false,
  });
});

// GET /auth/service/:id/url — Get OAuth URL for service
integrations.get("/auth/service/:id/url", async (c) => {
  const user = c.get("user");
  const serviceId = c.req.param("id") as ServiceId;
  const service = SERVICES[serviceId];

  if (!service) {
    return c.json({ error: "Unknown service" }, 400);
  }

  const redirectUri = `${process.env.API_URL || "https://api.syogun.com"}/auth/service/${serviceId}/callback`;
  const state = Buffer.from(JSON.stringify({ userId: user.id })).toString("base64url");

  let url: string;
  if (serviceId === "slack") {
    url = `${service.authUrl}?client_id=${process.env.SLACK_CLIENT_ID}&scope=${service.scopes.join(",")}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`;
  } else {
    // Google services
    url = `${service.authUrl}?client_id=${process.env.GOOGLE_CLIENT_ID}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent(service.scopes.join(" "))}&access_type=offline&prompt=consent&state=${state}`;
  }

  return c.json({ url });
});

// GET /auth/service/:id/callback — OAuth callback
integrations.get("/auth/service/:id/callback", async (c) => {
  const serviceId = c.req.param("id") as ServiceId;
  const code = c.req.query("code");
  const state = c.req.query("state");

  if (!code || !state) {
    return c.json({ error: "Missing code or state" }, 400);
  }

  let userId: string;
  try {
    const decoded = JSON.parse(Buffer.from(state, "base64url").toString());
    userId = decoded.userId;
  } catch {
    return c.json({ error: "Invalid state" }, 400);
  }

  const redirectUri = `${process.env.API_URL || "https://api.syogun.com"}/auth/service/${serviceId}/callback`;

  // Exchange code for tokens
  let tokenData: { access_token: string; refresh_token?: string; expires_in?: number };

  if (serviceId === "slack") {
    const resp = await fetch("https://slack.com/api/oauth.v2.access", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.SLACK_CLIENT_ID || "",
        client_secret: process.env.SLACK_CLIENT_SECRET || "",
        code,
        redirect_uri: redirectUri,
      }),
    });
    const data = await resp.json() as Record<string, unknown>;
    tokenData = {
      access_token: (data.access_token as string) || "",
      expires_in: 0, // Slack tokens don't expire
    };
  } else {
    const resp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        code,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    tokenData = await resp.json() as typeof tokenData;
  }

  if (!tokenData.access_token) {
    return c.json({ error: "Token exchange failed" }, 400);
  }

  // Store token (expires_at is BIGINT — Unix timestamp in ms)
  const expiresAt = tokenData.expires_in
    ? Date.now() + tokenData.expires_in * 1000
    : null;

  await supabaseAdmin.from("service_tokens").upsert(
    {
      user_id: userId,
      service: serviceId,
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token || null,
      expires_at: expiresAt,
    },
    { onConflict: "user_id,service" },
  );

  // Return success page that closes the window
  return c.html(`
    <html>
    <body style="background:#0A0A0A;color:#F0EDE8;font-family:Inter,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">
      <div style="text-align:center;">
        <p style="color:#C9A84C;font-size:24px;">✓</p>
        <p>${SERVICES[serviceId]?.name || serviceId} connected successfully.</p>
        <p style="color:#8A8580;font-size:13px;margin-top:8px;">You can close this window.</p>
      </div>
      <script>setTimeout(() => window.close(), 2000);</script>
    </body>
    </html>
  `);
});

// POST /auth/service/:id/disconnect — Disconnect service
integrations.post("/auth/service/:id/disconnect", async (c) => {
  const user = c.get("user");
  const serviceId = c.req.param("id");

  const { error } = await supabaseAdmin
    .from("service_tokens")
    .delete()
    .eq("user_id", user.id)
    .eq("service", serviceId);

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ disconnected: true });
});

// GET /integrations — List all connected services for user
integrations.get("/", async (c) => {
  const user = c.get("user");

  const { data, error } = await supabaseAdmin
    .from("service_tokens")
    .select("service, expires_at")
    .eq("user_id", user.id);

  if (error) return c.json({ error: error.message }, 500);

  const connected = Object.fromEntries(
    (data || []).map((t) => [
      t.service,
      { connected: true, expired: t.expires_at ? new Date(t.expires_at) < new Date() : false },
    ]),
  );

  return c.json({ services: connected });
});

export default integrations;
