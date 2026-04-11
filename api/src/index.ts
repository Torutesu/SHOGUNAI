import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { authMiddleware } from "./lib/auth.js";
import syncRoutes from "./routes/sync.js";
import searchRoutes from "./routes/search.js";
import agentRoutes from "./routes/agents.js";
import digestRoutes from "./routes/digest.js";
import stripeRoutes from "./routes/stripe.js";
import mcpRoutes from "./routes/mcp.js";
import routineRoutes from "./routes/routines.js";
import memoryRoutes from "./routes/memory.js";
import integrationRoutes from "./routes/integrations.js";
import waitlistRoutes from "./routes/waitlist.js";
import { startScheduler } from "./services/scheduler.js";
import { apiRateLimit, syncRateLimit, agentRateLimit } from "./lib/rate-limit.js";

import type { AppVariables } from "./lib/types.js";

const app = new Hono<{ Variables: AppVariables }>();

// Middleware
app.use("*", logger());
app.use(
  "*",
  cors({
    origin: [
      "tauri://localhost",
      "http://localhost:1420",
      process.env.APP_URL || "https://syogun.com",
    ],
    allowMethods: ["GET", "POST", "PUT", "DELETE"],
    allowHeaders: ["Content-Type", "Authorization"],
  }),
);

// Health check (no auth)
app.get("/health", (c) => {
  return c.json({
    status: "ok",
    service: "shogun-api",
    version: "0.1.0",
    timestamp: new Date().toISOString(),
  });
});

// Public routes (no auth)
app.route("/billing/webhook", stripeRoutes);
app.route("/waitlist", waitlistRoutes);

// Rate limiting
app.use("/sync/*", syncRateLimit);
app.use("/agents/*", agentRateLimit);
app.use("*", apiRateLimit);

// Protected routes
app.use("/sync/*", authMiddleware);
app.use("/search/*", authMiddleware);
app.use("/agents/*", authMiddleware);
app.use("/digest/*", authMiddleware);
app.use("/billing/checkout", authMiddleware);
app.use("/billing/portal", authMiddleware);
app.use("/mcp/*", authMiddleware);
app.use("/routines/*", authMiddleware);
app.use("/memory/*", authMiddleware);
app.use("/auth/service/*", authMiddleware);
app.use("/integrations/*", authMiddleware);

app.route("/sync", syncRoutes);
app.route("/search", searchRoutes);
app.route("/mcp", mcpRoutes);
app.route("/agents", agentRoutes);
app.route("/digest", digestRoutes);
app.route("/routines", routineRoutes);
app.route("/memory", memoryRoutes);
app.route("/billing", stripeRoutes);
app.route("/integrations", integrationRoutes);
app.route("/auth/service", integrationRoutes);

// 404
app.notFound((c) => {
  return c.json({ error: "Not found" }, 404);
});

// Error handler
app.onError((err, c) => {
  console.error("Unhandled error:", err);
  captureError(err instanceof Error ? err : new Error(String(err)));
  return c.json({ error: "Internal server error" }, 500);
});

// Initialize monitoring
import { initSentry, initPostHog, captureError } from "./lib/monitoring.js";
initSentry();
initPostHog();

// Start scheduler
startScheduler();

// Start server
const port = parseInt(process.env.PORT || "3000");
console.log(`SHOGUN API running on port ${port}`);

export default {
  port,
  fetch: app.fetch,
};
