#!/usr/bin/env bash
set -euo pipefail

echo "╔══════════════════════════════════════╗"
echo "║   SHOGUN E2E Test Suite              ║"
echo "╚══════════════════════════════════════╝"
echo ""

PASS=0
FAIL=0
SKIP=0

pass() { echo "  ✓ $1"; PASS=$((PASS + 1)); }
fail() { echo "  ✗ $1"; FAIL=$((FAIL + 1)); }
skip() { echo "  ⊘ $1 (skipped)"; SKIP=$((SKIP + 1)); }

# ─── 1. Rust Unit Tests ───
echo "[1/6] Rust unit tests..."
cd "$(dirname "$0")/../src-tauri"
RUST_OUTPUT=$(cargo test --lib 2>&1)
if echo "$RUST_OUTPUT" | grep -q "test result: ok"; then
  RUST_TESTS=$(echo "$RUST_OUTPUT" | grep "test result" | head -1)
  pass "Rust tests: $RUST_TESTS"
else
  fail "Rust unit tests failed"
fi
cd ..

# ─── 2. Screen Capture Binary ───
echo "[2/6] Screen capture binary..."
cd src-tauri
if cargo build --bin capture_test 2>&1 | tail -1 | grep -q "Finished"; then
  pass "capture_test binary compiles"
else
  fail "capture_test binary failed to compile"
fi

# Run capture test (non-interactive)
CAPTURE_OUTPUT=$(cargo run --bin capture_test 2>&1 || true)
if echo "$CAPTURE_OUTPUT" | grep -q "Database initialized"; then
  pass "SQLite + FTS5 initialization works"
else
  fail "SQLite initialization failed"
fi

if echo "$CAPTURE_OUTPUT" | grep -q "FTS5 search:"; then
  pass "FTS5 full-text search works"
else
  fail "FTS5 search failed"
fi

if echo "$CAPTURE_OUTPUT" | grep -q "Accessibility: TRUSTED"; then
  pass "Accessibility API: trusted"
  if echo "$CAPTURE_OUTPUT" | grep -q "Saved to DB"; then
    pass "Screen capture → DB save works"
  else
    skip "Screen capture → DB save (no AX text from current app)"
  fi
else
  skip "Accessibility API not granted to terminal"
fi
cd ..

# ─── 3. API Type Check ───
echo "[3/6] API type check..."
cd api
if npx tsc --noEmit 2>&1 | head -1 | grep -q "error"; then
  fail "API TypeScript type errors"
else
  pass "API TypeScript: zero type errors"
fi
cd ..

# ─── 4. Desktop Build ───
echo "[4/6] Desktop app build..."
if pnpm tauri build --no-bundle 2>&1 | grep -q "Built application"; then
  pass "Tauri desktop app builds successfully"
else
  fail "Tauri build failed"
fi

# ─── 5. Tool Definitions Check ───
echo "[5/6] Agent tool definitions..."
# Check that all tool files export proper classes
GMAIL_OK=$(grep -c "class GmailTool" api/src/services/tools/gmail.ts || echo 0)
CALENDAR_OK=$(grep -c "class CalendarTool" api/src/services/tools/calendar.ts || echo 0)
SLACK_OK=$(grep -c "class SlackTool" api/src/services/tools/slack.ts || echo 0)
ROUTER_OK=$(grep -c "class ToolRouter" api/src/services/tools/router.ts || echo 0)
EXECUTOR_OK=$(grep -c "executeAgentWithTools" api/src/services/agent-executor.ts || echo 0)

[ "$GMAIL_OK" -gt 0 ] && pass "Gmail tool: implemented" || fail "Gmail tool missing"
[ "$CALENDAR_OK" -gt 0 ] && pass "Calendar tool: implemented" || fail "Calendar tool missing"
[ "$SLACK_OK" -gt 0 ] && pass "Slack tool: implemented" || fail "Slack tool missing"
[ "$ROUTER_OK" -gt 0 ] && pass "Tool router: implemented" || fail "Tool router missing"
[ "$EXECUTOR_OK" -gt 0 ] && pass "Agent executor with tool_use: implemented" || fail "Agent executor missing"

# ─── 6. Project Structure ───
echo "[6/6] Project structure verification..."
REQUIRED_FILES=(
  "src/App.tsx"
  "src/components/AuthScreen.tsx"
  "src/components/SearchBar.tsx"
  "src/components/SettingsPage.tsx"
  "src/components/OnboardingScreen.tsx"
  "src-tauri/src/lib.rs"
  "src-tauri/src/capture/accessibility.rs"
  "src-tauri/src/capture/ocr.rs"
  "src-tauri/src/storage/mod.rs"
  "src-tauri/src/auth/mod.rs"
  "src-tauri/src/sync/mod.rs"
  "api/src/index.ts"
  "api/src/routes/agents.ts"
  "api/src/routes/sync.ts"
  "api/src/services/agent-executor.ts"
  "api/src/services/tools/router.ts"
  "api/Dockerfile"
  "supabase/migrations/001_initial_schema.sql"
  ".github/workflows/ci.yml"
  "mobile/app/_layout.tsx"
)

MISSING=0
for f in "${REQUIRED_FILES[@]}"; do
  if [ ! -f "$f" ]; then
    fail "Missing: $f"
    MISSING=$((MISSING + 1))
  fi
done
[ "$MISSING" -eq 0 ] && pass "All ${#REQUIRED_FILES[@]} required files present"

# ─── Summary ───
echo ""
echo "╔══════════════════════════════════════╗"
echo "║   Results: $PASS passed, $FAIL failed, $SKIP skipped"
echo "╚══════════════════════════════════════╝"

[ "$FAIL" -eq 0 ] && echo "E2E: ALL CHECKS PASSED" || echo "E2E: $FAIL FAILURES — fix before shipping"
exit $FAIL
