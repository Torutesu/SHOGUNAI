import { Context, Next } from "hono";

interface RateLimitConfig {
  windowMs: number;
  max: number;
}

const store = new Map<string, { count: number; resetAt: number }>();

// Clean up expired entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, val] of store) {
    if (val.resetAt < now) store.delete(key);
  }
}, 300_000);

export function rateLimit(config: RateLimitConfig) {
  return async (c: Context, next: Next) => {
    const ip = c.req.header("x-forwarded-for") || c.req.header("cf-connecting-ip") || "unknown";
    const path = new URL(c.req.url).pathname.split("/")[1] || "default";
    const key = `${ip}:${path}`;
    const now = Date.now();

    let entry = store.get(key);
    if (!entry || entry.resetAt < now) {
      entry = { count: 0, resetAt: now + config.windowMs };
      store.set(key, entry);
    }

    entry.count++;

    c.header("X-RateLimit-Limit", String(config.max));
    c.header("X-RateLimit-Remaining", String(Math.max(0, config.max - entry.count)));
    c.header("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > config.max) {
      return c.json(
        { error: "Too many requests. Please try again later." },
        429,
      );
    }

    await next();
  };
}

// Preset configs
export const apiRateLimit = rateLimit({ windowMs: 60_000, max: 60 }); // 60 req/min
export const authRateLimit = rateLimit({ windowMs: 300_000, max: 10 }); // 10 req/5min
export const syncRateLimit = rateLimit({ windowMs: 60_000, max: 30 }); // 30 req/min
export const agentRateLimit = rateLimit({ windowMs: 60_000, max: 5 }); // 5 req/min
