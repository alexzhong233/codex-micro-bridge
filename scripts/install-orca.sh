#!/usr/bin/env sh
# Build native binaries and validate/load the Orca plugin.
# Author: zhongzhaorui
set -eu

REPO_ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
ORCA_PKG="$REPO_ROOT/packages/orca"

node "$REPO_ROOT/scripts/sync-shared.mjs"
sh "$REPO_ROOT/scripts/build-native.sh"

if command -v orca >/dev/null 2>&1; then
  orca plugin validate "$ORCA_PKG"
  echo "Orca plugin validated at $ORCA_PKG."
  echo "To load in Orca dev mode: orca plugin dev load \"$ORCA_PKG\" --approve"
else
  echo "orca CLI not found. Built binaries into $ORCA_PKG/native."
fi
