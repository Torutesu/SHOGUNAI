# SHOGUN

AI-native personal OS. Captures your screen, builds persistent Work Memory, and runs agents while you sleep.

## Architecture

```
Desktop (Tauri v2)            Cloud (Hono)              Mobile (Expo)
┌────────────────────┐    ┌─────────────────────┐    ┌──────────────┐
│ Accessibility API  │    │ Sync API            │    │ Search       │
│ Vision OCR         │    │ Semantic Search     │    │ Digest       │
│ CoreAudio+Whisper  │───▶│ Agent Engine (L1-3) │◀───│ Agents       │
│ SQLite + FTS5      │    │ Routines Scheduler  │    │ Memory       │
│ Knowledge Graph    │    │ Morning Briefing    │    │ Settings     │
│ PII Masking        │    │ Memory API (Pro)    │    └──────────────┘
└────────────────────┘    │ Stripe Billing      │
                          │ pgvector            │
                          └─────────────────────┘
```

## Key Screens

- **New Thread** — Main prompt with Agent/Memory mode toggles
- **Search** — Natural language cross-app search with context
- **Agents** — Active agents + library (Meeting Closer, Email Drafter, etc.)
- **Memory** — Knowledge graph, timeline feed, stats
- **Meeting Notes** — Auto-generated summaries, action items, email drafts
- **Routines** — Morning Briefing, EOD Digest, Weekly Review, etc.
- **Command Palette** (⌘+Space) — Global floating action search
- **Daily Briefing** — Morning overlay with meetings, tasks, priority replies

## Pricing

| Free | Standard $49/mo | Pro $99/mo |
|------|----------------|------------|
| Budget model | Built-in API | BYOK + model selection |
| Limited memory | Full memory (capped) | Unlimited memory |
| Limited agents | 1-2 agents | Unlimited agents + Pipes |
| — | — | Memory API + Analytics |

## Prerequisites

- Rust 1.70+
- Node.js 22+
- pnpm 10+
- macOS 13+ (desktop app)

## Quick Start

```bash
./scripts/setup.sh
supabase start && supabase db reset  # optional
cd api && pnpm dev                    # API server
pnpm tauri dev                        # desktop app
```

## Project Structure

```
├── src/                    # Desktop frontend (React)
│   ├── components/         # UI components
│   └── i18n.tsx            # EN/JA translations
├── src-tauri/              # Desktop backend (Rust)
│   └── src/
│       ├── auth/           # Supabase Auth + Keychain
│       ├── capture/        # Accessibility API + OCR + Audio
│       ├── storage/        # SQLite + FTS5 + Knowledge Graph
│       ├── privacy/        # PII masking
│       ├── crypto/         # AES-256-GCM + Argon2id
│       ├── sync/           # Cloud sync engine
│       └── commands.rs     # Tauri IPC commands
├── api/                    # Cloud API (Hono + TypeScript)
├── mobile/                 # Mobile (Expo + React Native)
├── supabase/               # Database migrations
├── web/                    # Landing page + demo
└── .github/workflows/      # CI/CD
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Desktop | Tauri v2 (Rust + React) |
| Capture | macOS Accessibility API + Vision OCR + CoreAudio + Whisper.cpp |
| Local DB | SQLite + FTS5 |
| Cloud DB | pgvector on Supabase |
| API | Hono (TypeScript) |
| Agent Runtime | L1/L2/L3 execution + BYOK LLM router |
| Auth | Supabase Auth |
| Payments | Stripe (Free/Standard/Pro) |
| Mobile | Expo (React Native) |
| CI/CD | GitHub Actions + Cloud Run |

## Design System

- **Theme**: Dark only (#0A0A0A base)
- **Accent**: Gold #C9A84C
- **Fonts**: Inter + Noto Sans JP + JetBrains Mono
- **Radius**: 4px–14px
- **Animations**: 200ms ease-out standard

## License

Proprietary — Select KK
