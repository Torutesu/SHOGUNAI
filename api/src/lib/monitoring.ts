import * as Sentry from "@sentry/node";
import { PostHog } from "posthog-node";

// Initialize Sentry for error tracking
export function initSentry() {
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV || "development",
      tracesSampleRate: 0.1,
    });
    console.log("[Monitoring] Sentry initialized");
  }
}

// Initialize PostHog for analytics
let posthog: PostHog | null = null;

export function initPostHog() {
  if (process.env.POSTHOG_API_KEY) {
    posthog = new PostHog(process.env.POSTHOG_API_KEY, {
      host: process.env.POSTHOG_HOST || "https://app.posthog.com",
    });
    console.log("[Monitoring] PostHog initialized");
  }
}

// Track an event
export function trackEvent(
  userId: string,
  event: string,
  properties?: Record<string, unknown>,
) {
  posthog?.capture({
    distinctId: userId,
    event,
    properties,
  });
}

// Track agent execution
export function trackAgentRun(
  userId: string,
  agentName: string,
  status: string,
  tokensUsed: number,
) {
  trackEvent(userId, "agent_run", {
    agent_name: agentName,
    status,
    tokens_used: tokensUsed,
  });
}

// Track search
export function trackSearch(userId: string, mode: string, resultCount: number) {
  trackEvent(userId, "search", { mode, result_count: resultCount });
}

// Capture error to Sentry
export function captureError(error: Error, context?: Record<string, unknown>) {
  Sentry.captureException(error, { extra: context });
}

// Shutdown hooks
export async function shutdownMonitoring() {
  await Sentry.close(2000);
  await posthog?.shutdown();
}
