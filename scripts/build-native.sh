#!/usr/bin/env sh
# Build native HID and hook binaries for Antigravity and Orca packages.
# Author: zhongzhaorui
set -eu

REPO_ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
AGY_NATIVE="$REPO_ROOT/packages/agy/native"
ORCA_NATIVE="$REPO_ROOT/packages/orca/native"

mkdir -p "$AGY_NATIVE" "$ORCA_NATIVE"

UNAME_S="$(uname -s 2>/dev/null || printf 'unknown')"

if [ "$UNAME_S" = "Darwin" ]; then
  if command -v clang >/dev/null 2>&1; then
    echo "Building macOS native binaries..."
    clang -O2 -Wall -fobjc-arc \
      -framework Foundation \
      -framework AppKit \
      -framework ApplicationServices \
      -framework CoreFoundation \
      -framework CoreGraphics \
      -framework IOKit \
      "$REPO_ROOT/native/hid/macos/codex_micro_hid.m" \
      -o "$AGY_NATIVE/codex-micro-hid"
    cp "$AGY_NATIVE/codex-micro-hid" "$ORCA_NATIVE/codex-micro-hid"

    clang -O2 -Wall \
      "$REPO_ROOT/native/hook/macos/codex_micro_hook.c" \
      -o "$AGY_NATIVE/codex-micro-hook"

    chmod +x "$AGY_NATIVE/codex-micro-hid" "$AGY_NATIVE/codex-micro-hook" "$ORCA_NATIVE/codex-micro-hid"
  else
    echo "Warning: clang not found; skipping macOS native build." >&2
  fi
fi

if command -v go >/dev/null 2>&1; then
  echo "Building Windows Go binaries with -trimpath..."
  (
    cd "$REPO_ROOT/native/hid/win"
    GOOS=windows GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o "$AGY_NATIVE/codex-micro-hid.exe" .
  )
  cp "$AGY_NATIVE/codex-micro-hid.exe" "$ORCA_NATIVE/codex-micro-hid.exe"

  (
    cd "$REPO_ROOT/native/hook/win"
    GOOS=windows GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o "$AGY_NATIVE/codex-micro-hook.exe" .
  )
else
  echo "Warning: go not found; skipping Windows .exe build." >&2
fi

echo "Done. Built binaries placed in packages/agy/native and packages/orca/native."
