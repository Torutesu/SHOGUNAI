# SHOGUN — Product Hunt Copy

---

## Tagline (60 chars max)

  The AI that works while you sleep.

---

## Short description

  SHOGUN captures everything you see and runs agents 24/7.
  Your context, always captured. Your tasks, already handled.

---

## Long description (Product Hunt body)

Hey Product Hunt 👋

We built SHOGUN because we were frustrated with the same thing you probably are:

AI tools are smart — but they know nothing about you.
You have to brief them from scratch every session.
And when you close your laptop, everything stops.

SHOGUN fixes both of those things.

──────────────────────────────

🧠  WORK MEMORY

SHOGUN quietly reads your screen using macOS Accessibility API
(not screenshots — just text, zero privacy risk).
Everything you've seen is indexed and searchable in seconds.

Ask: "What did we decide about pricing last week?"
Ask: "Find that doc Sarah shared on Tuesday."
Ask: "What's the status of the Q2 launch?"

No copy-paste. No catching it up. It was already watching.

──────────────────────────────

⚡  ALWAYS-ON AGENT

This is where SHOGUN is different from every memory tool out there.

You set rules. SHOGUN executes them — while you sleep.

By morning:
  → Emails sorted and prioritized
  → Action items pulled from yesterday's calls
  → Follow-up drafts ready in your inbox
  → Urgent threads flagged before you wake up

Littlebird remembers. SHOGUN acts.

──────────────────────────────

📱  ONE CONTEXT, EVERYWHERE

Ask from your iPhone on the subway.
SHOGUN knows what you were working on at midnight on your Mac.

One persistent memory. Every device.

──────────────────────────────

🔑  BRING YOUR OWN KEY

We don't make money on your AI usage.

Bring your Claude, GPT-4o, or Gemini key.
SHOGUN charges $0 for AI. You use the best model at full capacity.
No throttling. No markup. No routing to cheaper providers.

──────────────────────────────

🏗  BUILT RIGHT

  - macOS Accessibility API (not screenshots) → minimal CPU, max privacy
  - Local SQLite + FTS5 for instant offline search
  - Cloud pgvector for semantic search + agent execution
  - Tauri (Rust + React) — lightweight 24/7 background process
  - AES-256 encrypted sync

──────────────────────────────

💰  PRICING

  Free — $0 (budget model, limited memory & agents — try before you buy)
  Standard — $49/month (annual) · $62/month (monthly) — built-in API, full memory
  Pro — $99/month (annual) · $125/month (monthly) — BYOK, unlimited everything, Pipes, Memory API

  Free tier requires no credit card.
  Team plan coming soon.

──────────────────────────────

We'd love to hear what you think.
Especially: what would you want your overnight agent to handle first?

— Select & the SHOGUN team

---

## Maker comment (first comment on PH)

Hey everyone — Select here, founder of SHOGUN.

Quick story on why we built this:

I was running multiple products in parallel, using 6+ AI tools daily,
and spending more time briefing AI than actually working.
Every morning I'd wake up to an inbox full of things
that "needed my attention" — when most of them
could have been handled while I was asleep.

The memory tools were great for search.
But none of them actually did anything.

So we built SHOGUN: work memory + always-on agent.
Tauri app, Accessibility API (not screenshots), free tier to try, BYOK on Pro.

Three questions I'd love your feedback on:

  1. What would you want your overnight agent to handle first?
  2. BYOK vs managed AI — which matters more to you?
  3. What's the one thing missing from every AI tool you use today?

Happy to answer any technical questions too.
Stack is all open to discuss.

Thanks for checking it out 🙏

---

## Launch tweet (X / Twitter — day of launch)

We just launched SHOGUN on Product Hunt.

Most AI tools make you do the work.
Brief them. Catch them up. Close your laptop, everything stops.

SHOGUN flips that.

  → Reads your screen (text only, no screenshots)
  → Builds a persistent memory of your work
  → Runs agents while you sleep

Free tier to try. BYOK on Pro — we charge $0 for AI.

Start free, no CC.

[PH link]

What would you want your agent to handle tonight?

---

## Morning digest viral template
# 毎朝シェアされる設計 — バイラルコンテンツ

While I slept, SHOGUN:

  → Processed 14 emails
  → Extracted 8 action items from yesterday's calls
  → Drafted 3 follow-ups
  → Flagged 1 urgent thread from a client

Woke up to a clean inbox and a to-do list I didn't have to write.

This is what AI was supposed to feel like.

syogun.com

---

## Show HN post

Title:
  Show HN: SHOGUN – Screen memory + always-on agents, BYOK, built on Tauri

Body:
  I built SHOGUN after getting frustrated that every AI tool
  required me to brief it from scratch each session.

  The product has two parts:

  1. Work Memory
     Uses macOS Accessibility API (not screenshots) to read
     structured text from active apps. Stores in local SQLite + FTS5.
     Syncs diffs to cloud pgvector for semantic search + mobile access.

  2. Always-on Agent
     Cron-style execution on Cloud Run. Uses your own API key
     (Claude, GPT, Gemini) to run tasks overnight — email triage,
     action item extraction, follow-up drafts, morning digest.

  Key technical decisions:
  - Tauri (Rust + React) over Electron → 10x lighter for background process
  - Accessibility API over OCR → faster, more accurate, less CPU
  - BYOK → 0 AI cost to us, users get full model capability
  - Local-first sync → write to SQLite first, async push diffs to cloud

  Closest competitors:
  - Littlebird ($11M raised Mar 2026 — memory only, no BYOK, no true agent)
  - Screenpipe (OSS, Tauri, local-only, no SaaS)
  - Zo Computer (cloud Linux VM, dev-focused, no memory layer)

  SHOGUN sits in the gap: memory + agent + BYOK + non-technical UX.

  Happy to discuss architecture, competitive landscape,
  or why Tauri over Electron.

  Try it: syogun.com (free tier, no CC — Pro for BYOK at $99/mo)

---

Version: 2.0
Language: English (日本語注釈付き)
Last updated: April 2026
syogun.com
