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
Only product combining Work Memory + Always-on Agents + BYOK + Mobile access.

---

## 4. Value Proposition

**Core statement:**
> SHOGUN captures everything you've seen and keeps working while you sleep.

**The 3 Pillars:**
① Work Memory — Everything you've seen is searchable
② Always-on Agents — Execute tasks autonomously while you sleep
③ One Context, Everywhere — Query from any device

---

## 5. Technical Architecture

### 5-1. App Framework: Tauri (Rust + React)
- Tauri v2 with Rust backend, React frontend
- 10x lighter than Electron (~5MB vs ~150MB)
- Rust for high-performance screen capture and OCR

### 5-2. Capture Strategy
① macOS Accessibility API — structured UI text (priority)
② Apple Vision.framework OCR — fallback for PDFs, images
③ CoreAudio + Whisper.cpp — system audio + mic, local transcription
- Event-driven differential capture (not continuous polling)
- Auto-detect Zoom/Meet/Teams calls, speaker diarization

### 5-3. Memory Architecture
- Local-first: SQLite + FTS5 + pgvector
- Hot/Warm/Cold 3-tier memory structure
- Knowledge graph: people, organizations, projects, tasks, documents
- Auto-tagging and clustering
- Standard plan: memory cap / Pro: unlimited

### 5-4. Agent Execution Levels
- **L1: Auto** — summaries, tags, reminders (no approval needed)
- **L2: Propose → One-click approve** — drafts, task extraction, meeting notes
- **L3: Explicit confirmation** — send emails, post messages, create events

### 5-5. Data Flow

```
[Mac — Local Layer]
Screen Capture (event-driven)
  → Accessibility API → Vision OCR fallback → Whisper.cpp (audio)
  → PII masking → Local SQLite + FTS5
  → Background async → encrypt (AES-256) → push cloud diffs

[Cloud — Minimal Layer]
pgvector (Supabase) → Embeddings → Semantic search
Agent Engine (Cloud Run) → Cron scheduler → Tool execution
API Gateway (Hono) → Auth → REST endpoints

[Mobile — Query Layer]
React Native → Query pgvector → Agent instructions → Digest
```

### 5-6. Model Strategy
- Memory indexing/classification → Haiku / Flash (cost optimal)
- Agent reasoning/complex tasks → Sonnet
- Daily search/summaries → local small models (Qwen3-14B etc.)
- Chinese models (DeepSeek etc.) → opt-in only with explicit consent
- Pro BYOK / local models (Ollama) → supported but user-responsible

### 5-7. Infrastructure Cost (per user/month)
~$2–5/user/month at scale → ~90% gross margin at $49/mo

### 5-8. Full Tech Stack
Desktop: Tauri v2 (Rust + React)
Capture: macOS Accessibility API → Vision OCR → CoreAudio + Whisper.cpp
Local DB: SQLite + FTS5
Cloud DB: pgvector on Supabase
Agent Runtime: Cloud Run (TypeScript)
API: Hono (TypeScript)
Auth: Supabase Auth
Mobile: React Native (Expo)
Payments: Stripe
Monitoring: Sentry + PostHog

---

## 6. Pricing

| Plan | Price | Features |
|------|-------|---------|
| Free | $0 | Budget model, limited memory, limited agents, no API/analytics |
| Standard | $49/mo | Built-in API (hidden routing), full Work Memory (capped), 1-2 agents |
| Pro | $99/mo | BYOK, model selection, local models, unlimited memory/agents, Pipes, API, analytics |

Trial: 7 days free, no credit card required.

---

## 7. UI/UX Architecture

### Design Principles
- Littlebird structure as base (left sidebar + main area) with Agents + Memory additions
- Dark theme only
- Fonts: Inter (English) + Noto Sans JP (Japanese fallback) + JetBrains Mono (code)
- Minimal animations, 200ms ease-out standard
- macOS native window behavior (traffic light buttons, hiddenTitleBar)
- Window: default 860×600px, min 640×480px, resizable

### Color System
```
Backgrounds:  #0A0A0A (base), #111111 (surface), #1A1A1A (surface-alt), #161616 (input)
Borders:      #2A2A2A (standard), #1F1F1F (subtle)
Gold:         #C9A84C (primary), #E2C97E (light), #7A6330 (dim), rgba(201,168,76,0.12) (glow)
Text:         #F0EDE8 (primary), #8A8580 (secondary), #3D3B38 (disabled), #C9A84C (gold)
Status:       #3DAA6E (active), #C4873A (warn), #B84455 (error), #3A6EA8 (info)
Radius:       4px (sm), 8px (md), 14px (lg), 9999px (full)
```

### Screen Map
1. **Left Sidebar** (240px) — Logo, nav (New Thread, Search, Agents, Memory, Meeting Notes, Routines), recents, Memory status, account
2. **New Thread (Home)** — Main prompt input, suggest cards, connected apps
3. **Search** — Natural language cross-app search with context
4. **Agents** — Running agents, agent library (presets + custom), toggle on/off
5. **Memory** — Knowledge graph visualizer, stats, timeline feed, filters
6. **Meeting Notes** — Setup wizard, auto-generated summaries/actions/emails
7. **Routines** — Preset + custom routines (Morning Briefing, EOD Digest, etc.)
8. **Settings** — General, Privacy, Model & BYOK, Agents, Integrations, Subscription
9. **Command Palette** (⌘+Space) — Global floating search/action palette
10. **Agent Approval Toast** (L2) — Bottom-right approval cards with timeout
11. **Focus Mode** — Full-screen single-task overlay
12. **Daily Briefing** — Morning overlay with meetings, tasks, priority replies

### Agent Presets
- Meeting Closer (meeting end → notes + email draft)
- Email Drafter (incoming email → reply draft)
- Daily Briefer (morning summary)
- Task Extractor (conversations → task list)
- Pipe Builder (custom automation, Pro only)

### Routine Presets
- Morning Briefing (Daily 7:00, Popular)
- End of Day Digest (Daily 18:00)
- Weekly Review (Monday 6:00)
- Agent Digest (Daily 20:00)
- Communication Review (Sunday 19:00)
- Monthly Review (1st of month, 7:00)

---

## 8. Integrations

Gmail / Outlook, Google Calendar / Microsoft Calendar,
Slack / Teams, Notion / Google Docs / Confluence,
Asana / Linear / Jira, Browser extensions (Chrome / Safari),
Computer Use (GUI automation) for legacy systems without APIs.

---

## 9. Security & Privacy

- Default models: Anthropic / OpenAI only
- Data traceability: users see what data was sent where
- App-level blacklist/whitelist
- Local PII auto-masking
- Audit logs standard
- Enterprise: VPC isolation ready
- BYOK users: self-responsible (explicit disclaimer)
- Future: SSO, enterprise audit logs

---

## 10. Brand

Tone: Powerful × Stealth × Precise
Background: #0A0A0A
Accent Gold: #C9A84C
Fonts: Inter + Noto Sans JP (body) / JetBrains Mono (code)
Radius: 4px–14px (rounded, not sharp)
Motif: Kamon (家紋) — geometric, Japanese, symbolic

---

## 11. Key Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| App framework | Tauri (Rust + React) | Lighter than Electron, proven by Screenpipe |
| Capture method | Accessibility API first | Littlebird approach, accurate, low CPU |
| Pricing | Free/$49/$99 three-tier | Free for acquisition, Standard for retention, Pro for power users |
| BYOK | Pro only | Standard uses managed routing, Pro gets full control |
| Model routing | Haiku for indexing, Sonnet for reasoning | Cost optimization |
| Platform | macOS first | Same as all competitors; Windows V2+ |
| Mobile | Query-only (React Native) | Capture is Mac-only |

---

## 12. Out of V1 Scope

- Windows support (V2+)
- Cloud PC / Linux VM
- Custom domain hosting
- Team features (V1.5)
- Self-hosted option
- Third-party developer API (V2+)
- Hardware / wearable

---

Last updated: April 2026
Maintained by: Select (Select KK)
syogun.com
