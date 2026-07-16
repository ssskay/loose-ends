#!/usr/bin/env bash
# Build dist/loose-ends-chrome.zip for Chrome Web Store submission.
#
# - Packages from committed HEAD (git archive), so in-flight working-tree
#   changes never leak into a release zip.
# - Strips "host_permissions" from the manifest: Chrome's "tabs" permission
#   already exposes tab titles/URLs; <all_urls> is only needed by Safari and
#   would trigger in-depth review + a scary install warning on Chrome.
# - Excludes tests/ and README.md from the zip.
#
# Usage: ./extension/pack-chrome.sh   (from the repo root or extension/)

set -euo pipefail

log() { printf '[pack-chrome] %s\n' "$*"; }

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
DIST="$ROOT/dist"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

log "packaging from HEAD: $(git rev-parse --short HEAD) — $(git log -1 --format=%s)"
git archive HEAD extension/ | tar -x -C "$STAGE"

cd "$STAGE/extension"
rm -rf tests README.md pack-chrome.sh

python3 - <<'PY'
import json
with open('manifest.json') as f:
    m = json.load(f)
removed = m.pop('host_permissions', None)
assert 'icons' in m and '128' in m['icons'], 'manifest must ship a 128px icon'
assert m['permissions'] == ['tabs', 'storage'], f"unexpected permissions: {m['permissions']}"
with open('manifest.json', 'w') as f:
    json.dump(m, f, indent=2)
print(f"[pack-chrome] stripped host_permissions: {removed}; version {m['version']}")
PY

VERSION="$(python3 -c "import json;print(json.load(open('manifest.json'))['version'])")"
mkdir -p "$DIST"
ZIP="$DIST/loose-ends-chrome-$VERSION.zip"
rm -f "$ZIP"
zip -qr "$ZIP" .   # manifest.json must sit at the zip ROOT
log "built $ZIP"
unzip -l "$ZIP" | sed -n '1,40p'
