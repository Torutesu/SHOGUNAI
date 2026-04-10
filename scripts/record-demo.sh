#!/bin/bash
# ──────────────────────────────────────────────────────
# SHOGUN Demo Recording Script
#
# Automates app interactions for screen recording.
# Run this while screen-recording with QuickTime or OBS.
#
# Usage:
#   chmod +x scripts/record-demo.sh
#   ./scripts/record-demo.sh
#
# Prerequisites:
#   - SHOGUN app running
#   - Screen recorder ready (press record before running)
#   - Accessibility permissions granted
# ──────────────────────────────────────────────────────

set -e

DELAY_SHORT=1
DELAY_MED=2
DELAY_LONG=3

echo "╔════════════════════════════════════════╗"
echo "║  SHOGUN Demo Recording Script          ║"
echo "║  Start your screen recorder now!       ║"
echo "╚════════════════════════════════════════╝"
echo ""
echo "Starting in 5 seconds..."
sleep 5

# ── Step 1: Focus SHOGUN app ──
echo "[1/6] Focusing SHOGUN..."
osascript -e 'tell application "SHOGUN" to activate' 2>/dev/null || \
osascript -e 'tell application "shogun" to activate' 2>/dev/null || \
echo "  ⚠ Could not find SHOGUN app. Continuing with frontmost app."
sleep $DELAY_MED

# ── Step 2: Navigate to Search (Cmd+K) ──
echo "[2/6] Opening search..."
osascript -e '
  tell application "System Events"
    keystroke "k" using command down
  end tell
'
sleep $DELAY_MED

# ── Step 3: Type search query slowly ──
echo "[3/6] Typing search query..."
QUERY="What did we decide about pricing"
osascript -e "
  tell application \"System Events\"
    set queryChars to every character of \"$QUERY\"
    repeat with c in queryChars
      keystroke c
      delay 0.08
    end repeat
  end tell
"
sleep $DELAY_LONG

# ── Step 4: Click first result (simulate) ──
echo "[4/6] Viewing search results..."
sleep $DELAY_LONG

# ── Step 5: Navigate to settings (Cmd+,) ──
echo "[5/6] Opening settings..."
osascript -e '
  tell application "System Events"
    keystroke "," using command down
  end tell
'
sleep $DELAY_LONG

# ── Step 6: Back to chat ──
echo "[6/6] Navigating to chat..."
osascript -e '
  tell application "System Events"
    key code 53  -- Escape
  end tell
'
sleep $DELAY_MED

echo ""
echo "✓ Demo sequence complete!"
echo "  Stop your screen recorder now."
echo ""

# ── Optional: Open the web demo page too ──
read -p "Open the web demo in browser? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
  open "$(dirname "$0")/../web/demo.html"
fi
