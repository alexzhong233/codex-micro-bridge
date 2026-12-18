#!/usr/bin/env sh
# Build native binaries and install the Antigravity plugin cleanly.
# Author: zhongzhaorui
set -eu

REPO_ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
PLUGIN_DIR="${AGY_PLUGIN_DIR:-$HOME/.gemini/config/plugins/codex-micro-agy}"

node "$REPO_ROOT/scripts/sync-shared.mjs"
sh "$REPO_ROOT/scripts/build-native.sh"

mkdir -p "$PLUGIN_DIR"
rm -rf "$PLUGIN_DIR/native" "$PLUGIN_DIR/scripts" "$PLUGIN_DIR/sidecars" "$PLUGIN_DIR/assets"
cp "$REPO_ROOT/packages/agy/plugin.json" "$REPO_ROOT/packages/agy/hooks.json" "$PLUGIN_DIR/"
if [ -d "$REPO_ROOT/packages/agy/assets" ]; then
  cp -R "$REPO_ROOT/packages/agy/assets" "$PLUGIN_DIR/assets"
fi
cp -R "$REPO_ROOT/packages/agy/scripts" "$PLUGIN_DIR/scripts"
cp -R "$REPO_ROOT/packages/agy/sidecars" "$PLUGIN_DIR/sidecars"
cp -R "$REPO_ROOT/packages/agy/native" "$PLUGIN_DIR/native"

if command -v agy >/dev/null 2>&1; then
  agy plugin validate "$PLUGIN_DIR" --strict
  agy plugin enable codex-micro-agy || true
fi

echo "Installed codex-micro-agy to $PLUGIN_DIR"
