#!/usr/bin/env bash
set -euo pipefail

echo "╔══════════════════════════════════════╗"
echo "║   SHOGUN — Supabase Setup            ║"
echo "╚══════════════════════════════════════╝"
echo ""

# Check supabase CLI
if ! command -v supabase &>/dev/null; then
  echo "Supabase CLI not found. Installing..."
  brew install supabase/tap/supabase
fi

echo "Supabase CLI version: $(supabase --version)"
echo ""

# Check if already linked
if [ -f "supabase/.temp/project-ref" ]; then
  echo "Project already linked."
else
  echo "=== Step 1: Create Supabase Project ==="
  echo ""
  echo "  1. Go to https://supabase.com/dashboard"
  echo "  2. Click 'New Project'"
  echo "  3. Name: SHOGUN"
  echo "  4. Region: Northeast Asia (Tokyo) recommended"
  echo "  5. Generate a strong database password"
  echo "  6. Copy your Project Reference ID"
  echo ""
  read -p "Enter your Project Reference ID: " PROJECT_REF

  echo ""
  echo "Linking project..."
  supabase link --project-ref "$PROJECT_REF"
fi

echo ""
echo "=== Step 2: Apply Migrations ==="
echo ""
supabase db push
echo "  Migrations applied successfully."

echo ""
echo "=== Step 3: Enable pgvector ==="
echo ""
echo "  pgvector should be enabled via migration."
echo "  If not, go to Supabase Dashboard → Database → Extensions → Enable 'vector'"

echo ""
echo "=== Step 4: Configure Auth ==="
echo ""
echo "  Go to Supabase Dashboard → Authentication → Providers:"
echo ""
echo "  Email:"
echo "    ✓ Enable Email provider (should be on by default)"
echo "    ✓ Disable 'Confirm email' for beta testing"
echo ""
echo "  Google OAuth:"
echo "    1. Go to https://console.cloud.google.com/apis/credentials"
echo "    2. Create OAuth 2.0 Client ID (Web application)"
echo "    3. Authorized redirect URIs:"
echo "       https://<your-project>.supabase.co/auth/v1/callback"
echo "    4. Copy Client ID and Secret to Supabase → Auth → Google"
echo ""

echo ""
echo "=== Step 5: Get API Keys ==="
echo ""
echo "  Go to Supabase Dashboard → Settings → API"
echo "  Copy these values:"
echo ""

# Try to get keys from supabase CLI
SUPABASE_URL=$(supabase status --output json 2>/dev/null | python3 -c "import sys,json; print(json.load(sys.stdin).get('API_URL',''))" 2>/dev/null || echo "")
ANON_KEY=$(supabase status --output json 2>/dev/null | python3 -c "import sys,json; print(json.load(sys.stdin).get('ANON_KEY',''))" 2>/dev/null || echo "")

if [ -n "$SUPABASE_URL" ]; then
  echo "  SUPABASE_URL=$SUPABASE_URL"
  echo "  SUPABASE_ANON_KEY=$ANON_KEY"
else
  echo "  SUPABASE_URL=https://<your-project>.supabase.co"
  echo "  SUPABASE_ANON_KEY=<from dashboard>"
  echo "  SUPABASE_SERVICE_ROLE_KEY=<from dashboard>"
fi

echo ""
echo "=== Step 6: Create .env files ==="
echo ""

# API .env
if [ ! -f "api/.env" ]; then
  cp api/.env.example api/.env
  echo "  Created api/.env — fill in your values"
else
  echo "  api/.env already exists"
fi

# Desktop .env
if [ ! -f ".env" ]; then
  cat > .env << EOF
SUPABASE_URL=${SUPABASE_URL:-https://your-project.supabase.co}
SUPABASE_ANON_KEY=${ANON_KEY:-your-anon-key}
API_URL=http://localhost:3000
EOF
  echo "  Created .env"
else
  echo "  .env already exists"
fi

echo ""
echo "╔══════════════════════════════════════╗"
echo "║   Setup Complete!                    ║"
echo "╚══════════════════════════════════════╝"
echo ""
echo "  Next steps:"
echo "    1. Fill in api/.env with all required keys"
echo "    2. cd api && pnpm dev       # Start API"
echo "    3. pnpm tauri dev           # Start desktop app"
echo "    4. Grant Accessibility in System Settings"
echo ""
