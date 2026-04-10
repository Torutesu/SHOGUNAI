# SHOGUN V2 — Claude Code Context Document

> Single source of truth. Read before any implementation work.
> 日本語注釈は理解補助のため含まれています。英語が正式言語。

---

## 1. Product Overview

SHOGUN is an AI-native personal OS for global knowledge workers.
It captures everything you see on your screen, builds a persistent Work Memory,
and runs always-on agents that work while you sleep.

**One-line pitch:**
"Littlebird remembers. SHOGUN acts."

**Core insight:**
Memory is now a commodity — Rewind, Littlebird, Limitless all do it.
The real frontier is action: agents that execute tasks autonomously, 24/7,
based on accumulated context. No competitor fully owns this yet.

**Target URL:** syogun.com

---

## 2. Target User (ICP)

- Technically-aware but non-engineer PMs, operators, and business-side professionals
- Currently using 3–7 AI tools manually, stitching them together by hand
- Frustrated that "AI is smart but knows nothing about me"
- Productive only while awake — work stops when they sleep
- Global, English-first, remote-native

**Their daily pain:**
- Copy-pasting context into ChatGPT every single session
- Searching Slack for "that thing someone said last week"
- Waking up to an inbox that didn't sort itself
- "What did we decide in that meeting?" asked 3x per day

**They are NOT:**
- Engineers who want a Linux cloud server (→ that's Zo Computer)
- People who just want meeting transcription (→ that's Granola/Otter)

---

## 3. Competitive Landscape

| Product | What they do | What they DON'T do |
|---------|--------------|-------------------|
| Rewind/Limitless | Screen recording + search | No agent, pivoted to hardware |
| Littlebird | Text reading + Routines ($11M raised, Mar 2026) | No BYOK, no true agent exec |
| Zo Computer | Personal cloud Linux VM | No memory layer, too technical |
| Screenpipe | OSS screen recorder + plugin system | No SaaS, no agent layer |
| Microsoft Recall | Screen recall in Windows | Mac users, privacy concerns |

**SHOGUN's position:**
Only product combining:
1. Work Memory (screen context capture)
2. Always-on Agent execution (tasks run while you sleep)
3. BYOK (no AI markup, use your own Claude/GPT/Gemini)
4. Mobile access (query your memory from anywhere)

---

## 4. Value Proposition

**Core statement:**
> SHOGUN captures everything you've seen and keeps working while you sleep.
> Your context, always captured. Your tasks, already handled.

**The 3 Pillars:**

① Work Memory
Everything you've seen on your Mac is searchable.
No notes, no copy-paste, no "what was that file called."
SHOGUN reads your screen and remembers it all —
so you never have to explain your work to an AI again.

② Always-on Agent
You set the rules. SHOGUN runs them.
While you sleep: emails sorted, tasks extracted, briefs prepared, follow-ups drafted.
By morning, your agent has already had a productive night.

③ One Context, Everywhere
Ask from your iPhone.
SHOGUN knows what you worked on at 11pm on your Mac.
One persistent memory. Every device.

**BYOK message:**
"We don't make money on your AI usage.
Bring your own API key. We just make it work harder."

---

## 5. Technical Architecture

### 5-1. App Framework: Tauri (Rust + React)

Decision rationale:
- Screenpipe (OSS) has proven Tauri works for this exact use case
- 10x lighter memory footprint than Electron — critical for 24/7 background process
- Rust for high-performance screen capture and OCR processing
- React frontend shared with web dashboard
- Binary ~5MB vs Electron's ~150MB

Fallback: If no Rust expertise → Electron + React for V1, migrate to Tauri in V2.

### 5-2. Screen Capture Strategy

Priority order:

  ① macOS Accessibility API  [TOP PRIORITY]
     - Reads structured UI text directly from app elements
     - 100% accuracy, zero OCR needed, minimal CPU
     - Works on: browsers, Slack, Notion, email, most Electron apps

  ② Apple Vision.framework OCR  [FALLBACK]
     - Used when Accessibility API returns no text
     - e.g., PDFs in Preview, video players, image-heavy apps
     - On-device, fast, no cloud dependency

  ③ CoreAudio + Whisper.cpp  [AUDIO]
     - System audio + mic capture
     - Whisper.cpp runs locally (Apple Silicon optimized)
     - Real-time meeting transcription

What we explicitly DO NOT capture:
- Password managers (1Password, Bitwarden, Keychain)
- Private/Incognito browser windows
- Sensitive form fields (credit card, SSN patterns)
- User-excluded apps

### 5-3. Data Flow

  [Mac — Local Layer]
  Screen Capture (event-driven, not polling)
    → Accessibility API: structured text (priority)
    → Vision.framework OCR: fallback
    → CoreAudio + Whisper.cpp: audio (local)
    ↓
  Local SQLite + FTS5
    → Immediate write (zero latency for user)
    → Full-text search works offline
    ↓
  Background async queue
    → Diff only (新規テキストブロックのみ)
    → Compress + encrypt (AES-256)
    → Push to cloud

  [Cloud — Minimal Layer]
  pgvector (Supabase or Neon — multi-tenant)
    → Embedding generation (text-embedding-3-small)
    → Semantic search index

  Agent Execution Engine
    → Cron-style scheduler (Cloud Run)
    → Tool execution: Gmail API, Calendar API, Slack API
    → BYOK router → user's Claude/GPT/Gemini key

  API Gateway (Hono or FastAPI)
    → Auth (Clerk or Supabase Auth)
    → REST endpoints for mobile + web dashboard

  [Mobile — Query Layer]
  React Native (iOS + Android)
    → Direct query to cloud pgvector
    → Send instructions to Agent Engine
    → Read morning digest / agent activity log

### 5-4. Sync Architecture

Principle: Local is Single Source of Truth.
Cloud = replica + agent execution environment.

Zero-lag guarantees:
1. Write-ahead local: SQLite write first, cloud push is async queue
2. Incremental sync: Only new text blocks pushed (diff, not full dump)
3. Optimistic UI: Mobile shows last known state instantly, updates on response
4. Offline resilience: Capture continues; sync resumes on reconnect

Sync frequency:
- Text context: Near-real-time (30-second batch push)
- Audio transcription: End of meeting + near-real-time chunks
- Agent results: Push on completion

### 5-5. Infrastructure Cost (per user/month)

  pgvector (Supabase, multi-tenant):    $1.00 – $3.00
  Agent execution (Cloud Run):          $0.50 – $2.00
  S3 storage (text only, compressed):   $0.05 – $0.10
  Bandwidth:                            $0.10 – $0.20
  TOTAL:                               ~$2 – $5 / user / month

At $49/month pricing → ~90% gross margin.
BYOK = LLM inference costs $0 to SHOGUN.

### 5-6. Full Tech Stack

  Desktop App:     Tauri (Rust + React)
  Screen Capture:  macOS Accessibility API → Vision.framework OCR
  Audio:           CoreAudio + Whisper.cpp (local)
  Local DB:        SQLite + FTS5
  Cloud DB:        pgvector on Supabase or Neon
  Agent Runtime:   Cloud Run (Python or Node.js)
  API:             Hono (TypeScript) or FastAPI (Python)
  Auth:            Clerk or Supabase Auth
  Mobile:          React Native
  Payments:        Stripe
  Monitoring:      Sentry + PostHog

---

## 6. Pricing

  Monthly:  $62 / month
  Annual:   $49 / month (billed $588/year — save $156 vs monthly)
  Trial:    7 days free · No credit card required
  BYOK:     User brings own API key · SHOGUN charges $0 for AI usage
  Team:     Coming soon (target: $99/seat/month, min 3 seats)

What's included:
- Work Memory — unlimited screen capture + search
- Always-on Agent — 24/7 task execution
- Mobile access — iOS + Android
- All AI models via BYOK
- Automatic meeting transcription
- Morning digest (agent activity report)

---

## 7. Go-to-Market

Phase 1: PLG via SNS (Month 1–3)
- Target: Technically-aware PMs and operators on X (Twitter)
- Viral mechanic: Auto-generated shareable morning digest
- Content hook: "What SHOGUN handled while I slept"

Phase 2: Product Hunt + Show HN (Month 2)
- Product Hunt: Target #1 Product of the Day
- Show HN: Emphasize BYOK + Tauri architecture

Phase 3: Team plan + referral (Month 4+)
- Referral: Give 1 month, get 1 month

---

## 8. Brand

  Tone:         Powerful × Stealth × Precise
  Background:   #080808
  Accent gold:  #C8A96E
  Typography:   Bebas Neue (headings) + DM Sans (body)
  Radius:       0px (sharp, precise)
  Motif:        Kamon (家紋) — geometric, Japanese, symbolic

---

## 9. Key Decisions (Already Made)

  App framework    → Tauri (Rust + React)         Lighter than Electron, proven by Screenpipe
  Capture method   → Accessibility API first        Littlebird approach — lighter, more accurate
  Cloud PC         → NOT in V1                      Over-engineered for ICP, inflates cost
  BYOK             → Yes, always                    Trust + 90% margin + model flexibility
  Trial length     → 7 days, no CC                  Memory needs 7 days to show real value
  Pricing          → $49/mo annual, $62/mo monthly  Competitive with Zo Pro, above Littlebird
  Mobile           → Query-only (React Native)      Capture is Mac-only; mobile = access layer
  Platform         → macOS first                    Same as all competitors; Windows V2+
  Tagline          → "Your work doesn't stop..."    Captures always-on agent value

---

## 10. Out of V1 Scope

- Windows support (V2+)
- Cloud PC / Linux VM (not our product)
- Custom domain hosting
- Team features (V1.5)
- Self-hosted option
- API for third-party developers (V2+)
- Hardware / wearable

---

Last updated: April 2026
Maintained by: Select (Select KK)
syogun.com
