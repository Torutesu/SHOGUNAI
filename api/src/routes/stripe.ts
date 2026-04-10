import { Hono } from "hono";
import Stripe from "stripe";
import { supabaseAdmin } from "../lib/supabase.js";
import type { AppVariables } from "../lib/types.js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const stripeRoutes = new Hono<{ Variables: AppVariables }>();

const PRICES = {
  monthly: process.env.STRIPE_PRICE_MONTHLY!, // $62/mo
  annual: process.env.STRIPE_PRICE_ANNUAL!, // $49/mo billed annually
};

// POST /billing/checkout — Create Stripe Checkout session
stripeRoutes.post("/checkout", async (c) => {
  const user = c.get("user");
  const { plan } = await c.req.json<{ plan: "monthly" | "annual" }>();

  // Get or create Stripe customer
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("stripe_customer_id")
    .eq("id", user.id)
    .single();

  let customerId = profile?.stripe_customer_id;

  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user.email,
      metadata: { user_id: user.id },
    });
    customerId = customer.id;

    await supabaseAdmin
      .from("profiles")
      .update({ stripe_customer_id: customerId })
      .eq("id", user.id);
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    line_items: [{ price: PRICES[plan], quantity: 1 }],
    success_url: `${process.env.APP_URL}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.APP_URL}/billing/cancel`,
    subscription_data: {
      trial_period_days: 7,
      metadata: { user_id: user.id },
    },
  });

  return c.json({ url: session.url });
});

// POST /billing/portal — Stripe Customer Portal
stripeRoutes.post("/portal", async (c) => {
  const user = c.get("user");

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("stripe_customer_id")
    .eq("id", user.id)
    .single();

  if (!profile?.stripe_customer_id) {
    return c.json({ error: "No billing account" }, 400);
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: profile.stripe_customer_id,
    return_url: `${process.env.APP_URL}/settings`,
  });

  return c.json({ url: session.url });
});

// POST /billing/webhook — Stripe Webhook handler
stripeRoutes.post("/webhook", async (c) => {
  const sig = c.req.header("stripe-signature")!;
  const body = await c.req.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch {
    return c.json({ error: "Invalid signature" }, 400);
  }

  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const subscription = event.data.object as Stripe.Subscription;
      const userId = subscription.metadata.user_id;
      if (!userId) break;

      const status = subscription.status === "active" ? "active" : "trial";
      const plan =
        subscription.items.data[0]?.price.id === PRICES.annual
          ? "annual"
          : "monthly";

      await supabaseAdmin
        .from("profiles")
        .update({
          subscription_status: status,
          subscription_plan: plan,
          stripe_subscription_id: subscription.id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", userId);
      break;
    }

    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      const userId = subscription.metadata.user_id;
      if (!userId) break;

      await supabaseAdmin
        .from("profiles")
        .update({
          subscription_status: "cancelled",
          updated_at: new Date().toISOString(),
        })
        .eq("id", userId);
      break;
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId =
        typeof invoice.customer === "string"
          ? invoice.customer
          : invoice.customer?.id;

      if (customerId) {
        await supabaseAdmin
          .from("profiles")
          .update({
            subscription_status: "expired",
            updated_at: new Date().toISOString(),
          })
          .eq("stripe_customer_id", customerId);
      }
      break;
    }
  }

  return c.json({ received: true });
});

export default stripeRoutes;
