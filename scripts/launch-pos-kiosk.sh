#!/usr/bin/env bash
###############################################################################
# launch-pos-kiosk.sh
#
# Launches Chrome (or Edge) in kiosk + kiosk-printing mode pointed at the
# IDURAR POS so receipts print directly to the default thermal printer with
# no browser print-dialogue window.
#
# Requires Chrome/Edge to NOT already be running under a normal user profile,
# because --kiosk-printing only applies to a fresh browser process.
#
# Usage (from repo root, macOS):
#   chmod +x scripts/launch-pos-kiosk.sh
#   ./scripts/launch-pos-kiosk.sh [APP_URL]
#
# Default APP_URL: http://localhost:3000/pos
###############################################################################
set -euo pipefail

APP_URL="${1:-http://localhost:3000/pos}"

# ---------------------------------------------------------------------------
# Detect platform and pick the browser binary
# ---------------------------------------------------------------------------
case "$(uname -s)" in
  Darwin*)
    # Prefer Google Chrome; fall back to Microsoft Edge.
    if [[ -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ]]; then
      BROWSER="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    elif [[ -x "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" ]]; then
      BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
    else
      echo "ERROR: Chrome or Edge not found in /Applications" >&2
      exit 1
    fi
    ;;
  Linux*)
    if command -v google-chrome >/dev/null 2>&1; then
      BROWSER="google-chrome"
    elif command -v chromium-browser >/dev/null 2>&1; then
      BROWSER="chromium-browser"
    elif command -v microsoft-edge >/dev/null 2>&1; then
      BROWSER="microsoft-edge"
    else
      echo "ERROR: Chrome/Edge not found on PATH" >&2
      exit 1
    fi
    ;;
  CYGWIN*|MINGW*|MSYS*|Windows_NT*)
    if [[ -x "/c/Program Files/Google/Chrome/Application/chrome.exe" ]]; then
      BROWSER="/c/Program Files/Google/Chrome/Application/chrome.exe"
    elif [[ -x "/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" ]]; then
      BROWSER="/c/Program Files (x86)/Google/Chrome/Application/chrome.exe"
    elif [[ -x "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" ]]; then
      BROWSER="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
    else
      echo "ERROR: Chrome or Edge not found" >&2
      exit 1
    fi
    ;;
  *)
    echo "ERROR: unsupported platform $(uname -s)" >&2
    exit 1
    ;;
esac

# ---------------------------------------------------------------------------
# Kill any existing Chrome/Edge so the kiosk flags take effect on a fresh
# process (--kiosk-printing is ignored if a normal profile is already open).
# ---------------------------------------------------------------------------
echo "Closing existing Chrome/Edge processes..."
case "$(uname -s)" in
  Darwin*)
    osascript -e 'quit app "Google Chrome"' 2>/dev/null || true
    osascript -e 'quit app "Microsoft Edge"' 2>/dev/null || true
    pkill -x "Google Chrome" 2>/dev/null || true
    pkill -x "Microsoft Edge" 2>/dev/null || true
    ;;
  Linux*)
    pkill -x chrome 2>/dev/null || true
    pkill -x chromium-browser 2>/dev/null || true
    pkill -x microsoft-edge 2>/dev/null || true
    ;;
  CYGWIN*|MINGW*|MSYS*|Windows_NT*)
    taskkill //IM chrome.exe //F 2>/dev/null || true
    taskkill //IM msedge.exe //F 2>/dev/null || true
    ;;
esac

sleep 1

# ---------------------------------------------------------------------------
# Launch
#   --kiosk                : fullscreen, no address bar / chrome UI
#   --kiosk-printing       : silent print to default printer, no dialogue
#   --app                  : optional; app-mode window (no tabs/omnibox)
#   --disable-print-preview: extra safety on older Chromium builds
# ---------------------------------------------------------------------------
echo "Launching kiosk POS at $APP_URL ..."
"$BROWSER" \
  --kiosk \
  --kiosk-printing \
  --disable-print-preview \
  --no-first-run \
  --disable-translate \
  --disable-sync \
  --restore-last-session=0 \
  "$APP_URL" \
  >/dev/null 2>&1 &

echo "POS kiosk launched (PID $!). Point your thermal printer at the OS default printer."
echo "Receipt printing happens automatically after each sale — no print dialogue."
