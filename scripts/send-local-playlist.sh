#!/usr/bin/env bash
set -euo pipefail

SOURCE="${1:-}"
TITLE="${2:-}"
SERIAL="${3:-${ANDROID_SERIAL:-}}"
PACKAGE="com.amahlink.tablet"

[[ -d "$SOURCE" ]] || { echo "Source folder not found: $SOURCE" >&2; exit 1; }
[[ -n "$TITLE" ]] || { echo "Usage: send-local-playlist.sh SOURCE_DIR TITLE [ANDROID_SERIAL]" >&2; exit 2; }

ADB_BIN="${ADB:-$(command -v adb 2>/dev/null || true)}"
if [[ -z "$ADB_BIN" && -x "$HOME/Library/Android/sdk/platform-tools/adb" ]]; then
  ADB_BIN="$HOME/Library/Android/sdk/platform-tools/adb"
fi
[[ -x "$ADB_BIN" ]] || { echo "adb was not found." >&2; exit 1; }

DEVICES="$($ADB_BIN devices | awk 'NR > 1 && $2 == "device" { print $1 }')"
if [[ -z "$SERIAL" ]]; then
  COUNT="$(printf '%s\n' "$DEVICES" | awk 'NF { count++ } END { print count + 0 }')"
  [[ "$COUNT" -eq 1 ]] || { echo "Specify the physical tablet serial when multiple devices are connected." >&2; exit 1; }
  SERIAL="$(printf '%s\n' "$DEVICES" | awk 'NF { print; exit }')"
fi
grep -Fxq "$SERIAL" <<<"$DEVICES" || { echo "Android device is not connected: $SERIAL" >&2; exit 1; }

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/amahlink-playlist.XXXXXX")"
trap 'rm -rf "$WORK_DIR"' EXIT
MANIFEST="$WORK_DIR/manifest.json"
PLAYLIST_ID="$(node scripts/build-local-playlist-manifest.mjs "$SOURCE" "$TITLE" "$MANIFEST")"
TARGET="/sdcard/Android/media/$PACKAGE/playlists/$PLAYLIST_ID"
LOCAL_COUNT="$(find "$SOURCE" -maxdepth 1 -type f -iname '*.mp3' | wc -l | tr -d ' ')"

printf 'Sending %s tracks to %s (%s)\n' "$LOCAL_COUNT" "$TITLE" "$SERIAL"
$ADB_BIN -s "$SERIAL" shell mkdir -p "$TARGET"
$ADB_BIN -s "$SERIAL" push "$SOURCE/." "$TARGET/"
$ADB_BIN -s "$SERIAL" push "$MANIFEST" "$TARGET/manifest.json"

REMOTE_COUNT="$($ADB_BIN -s "$SERIAL" shell "find '$TARGET' -maxdepth 1 -type f -name '*.mp3' | wc -l" | tr -d '\r ' )"
[[ "$REMOTE_COUNT" == "$LOCAL_COUNT" ]] || { echo "Transfer verification failed: expected $LOCAL_COUNT MP3s, found $REMOTE_COUNT." >&2; exit 1; }

$ADB_BIN -s "$SERIAL" shell am force-stop "$PACKAGE"
$ADB_BIN -s "$SERIAL" shell monkey -p "$PACKAGE" -c android.intent.category.LAUNCHER 1 >/dev/null
printf 'Transfer complete. Playlist ID: %s\n' "$PLAYLIST_ID"
printf 'The tablet will verify every SHA-256 checksum before registering the playlist.\n'
