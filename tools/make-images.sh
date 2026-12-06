#!/bin/bash
# Renders the link-preview picture and the icons with headless Chrome.
#   tools/make-images.sh
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
PROFILE="$(mktemp -d)"
trap 'rm -rf "$PROFILE"' EXIT

shoot() { # <width> <height> <page> <output>
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --no-first-run \
    --user-data-dir="$PROFILE" --force-device-scale-factor=1 \
    --window-size="$1,$2" --virtual-time-budget=2000 \
    --screenshot="$PWD/$4" "file://$PWD/$3" >/dev/null 2>&1
}

shoot 1200 630 tools/og.html og.png
shoot 512 512 tools/icon.html icon-512.png
sips -z 180 180 icon-512.png --out apple-touch-icon.png >/dev/null
sips -z 32 32 icon-512.png --out favicon-32.png >/dev/null
rm icon-512.png
cp tools/icon.svg favicon.svg
ls -l og.png apple-touch-icon.png favicon-32.png favicon.svg
