#!/usr/bin/env bash
set -euo pipefail

echo "=== SHOGUN Development Setup ==="
echo ""

# Check prerequisites
command -v node >/dev/null 2>&1 || { echo "Error: Node.js is required"; exit 1; }
command -v pnpm >/dev/null 2>&1 || { echo "Error: pnpm is required"; exit 1; }
command -v cargo >/dev/null 2>&1 || { echo "Error: Rust/Cargo is required"; exit 1; }

# 1. Install frontend dependencies
echo "[1/4] Installing frontend dependencies..."
pnpm install

# 2. Install API dependencies
echo "[2/4] Installing API dependencies..."
cd api && pnpm install && cd ..

# 3. Setup environment files
echo "[3/4] Setting up environment files..."
if [ ! -f api/.env ]; then
  cp api/.env.example api/.env
  echo "  Created api/.env — please fill in your values"
fi

if [ ! -f .env ]; then
  cat > .env << 'EOF'
# SHOGUN Desktop App
SUPABASE_URL=http://localhost:54321
SUPABASE_ANON_KEY=your-local-anon-key
API_URL=http://localhost:3000
EOF
  echo "  Created .env — please fill in your values"
fi

# 4. Check Supabase CLI
echo "[4/4] Checking Supabase CLI..."
if command -v supabase >/dev/null 2>&1; then
  echo "  Supabase CLI found. Run 'supabase start' to start local Supabase."
  echo "  Then run 'supabase db reset' to apply migrations."
else
  echo "  Supabase CLI not found. Install with:"
  echo "    brew install supabase/tap/supabase"
fi

echo ""
echo "=== Setup Complete ==="
echo ""
echo "Next steps:"
echo "  1. Fill in api/.env with your Supabase + Stripe keys"
echo "  2. supabase start          # Start local Supabase"
echo "  3. supabase db reset       # Apply migrations"
echo "  4. cd api && pnpm dev      # Start API server"
echo "  5. pnpm tauri dev          # Start desktop app"
