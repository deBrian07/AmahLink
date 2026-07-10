#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/apps/android"
VERSION="${1:-1.0.0}"

cd "$ANDROID_DIR"
./gradlew assembleDebug assembleRelease

mkdir -p "$ROOT_DIR/releases"
DEBUG_APK="$ANDROID_DIR/app/build/outputs/apk/debug/app-debug.apk"
RELEASE_APK="$ANDROID_DIR/app/build/outputs/apk/release/app-release.apk"

if [ -f "$DEBUG_APK" ]; then
  cp "$DEBUG_APK" "$ROOT_DIR/releases/AmahLink-v$VERSION-debug.apk"
fi
if [ -f "$RELEASE_APK" ]; then
  cp "$RELEASE_APK" "$ROOT_DIR/releases/AmahLink-v$VERSION.apk"
fi

echo "Release artifacts written to $ROOT_DIR/releases"
