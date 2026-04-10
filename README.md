# SHOGUN

AI-native personal OS. Captures your screen, builds persistent Work Memory, and runs agents while you sleep.

## Architecture

```
Desktop (Tauri)          Cloud (Hono)           Mobile (Expo)
┌──────────────┐    ┌──────────────────┐    ┌─────────────┐
│ Screen Cap   │    │ Sync API         │    │ Search      │
│ SQLite+FTS5  │───▶│ Semantic Search  │◀───│ Digest      │
│ System Tray  │    │ Agent Engine     │    │ Agents      │
│ Local Search │    │ Morning Digest   │    │ Settings    │
└──────────────┘    │ Stripe Billing   │    └─────────────┘
                    │ pgvector         │
                    └──────────────────┘
```

## Prerequisites

- Rust 1.70+
- Node.js 22+
- pnpm 10+
- macOS 13+ (desktop app)

## Quick Start

```bash
# 1. Setup
./scripts/setup.sh

# 2. Start local Supabase (optional, for cloud features)
supabase start
supabase db reset

# 3. Start API server
cd api && pnpm dev

# 4. Start desktop app
pnpm tauri dev
```

## Project Structure

```
├── src/                    # Desktop frontend (React + TailwindCSS)
├── src-tauri/              # Desktop backend (Rust)
│   └── src/
│       ├── auth/           # Supabase Auth + Keychain
│       ├── capture/        # Screen capture (Accessibility + OCR)
│       ├── storage/        # SQLite + FTS5
│       ├── settings/       # JSON config management
│       ├── sync/           # Cloud sync engine
│       └── commands.rs     # Tauri IPC (27 commands)
├── api/                    # Cloud API (Hono + TypeScript)
│   └── src/
│       ├── routes/         # sync, search, agents, digest, stripe
│       ├── services/       # Cron scheduler
│       └── lib/            # auth, byok, embedding, supabase
├── mobile/                 # Mobile app (Expo + React Native)
│   └── app/                # Expo Router pages
├── supabase/               # Database migrations
└── .github/workflows/      # CI/CD
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Desktop | Tauri v2 (Rust + React) |
| Screen Capture | macOS Accessibility API + Vision OCR |
| Local DB | SQLite + FTS5 |
| Cloud DB | pgvector on Supabase |
| API | Hono (TypeScript) |
| Agent Runtime | Cron scheduler + BYOK LLM router |
| Auth | Supabase Auth |
| Payments | Stripe |
| Mobile | Expo (React Native) |
| CI/CD | GitHub Actions + Cloud Run |

## Testing

```bash
# Rust tests
cd src-tauri && cargo test

# API type check
cd api && npx tsc --noEmit
```

## Deployment

See [DEPLOY.md](DEPLOY.md) for production deployment instructions.

## License

Proprietary — Select KK
