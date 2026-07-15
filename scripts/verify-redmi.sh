#!/usr/bin/env bash
set -euo pipefail

PACKAGE="com.amahlink.tablet"
ADMIN_CLASS="$PACKAGE.admin.AmahDeviceAdminReceiver"

ADB_BIN="${ADB:-$(command -v adb 2>/dev/null || true)}"
if [[ -z "$ADB_BIN" && -x "$HOME/Library/Android/sdk/platform-tools/adb" ]]; then
  ADB_BIN="$HOME/Library/Android/sdk/platform-tools/adb"
fi
[[ -x "$ADB_BIN" ]] || { echo "adb was not found. Set ADB=/path/to/adb." >&2; exit 1; }
adb_cmd() { "$ADB_BIN" "$@"; }

DEVICES="$(adb_cmd devices | awk 'NR > 1 && $2 == "device" { print $1 }')"
if [[ -n "${ANDROID_SERIAL:-}" ]]; then
  grep -Fxq "$ANDROID_SERIAL" <<<"$DEVICES" || { echo "ANDROID_SERIAL is not connected: $ANDROID_SERIAL" >&2; exit 1; }
  SERIAL="$ANDROID_SERIAL"
else
  DEVICE_COUNT="$(printf '%s\n' "$DEVICES" | awk 'NF { count++ } END { print count + 0 }')"
  [[ "$DEVICE_COUNT" -eq 1 ]] || { echo "Connect exactly one approved Android device or set ANDROID_SERIAL." >&2; exit 1; }
  SERIAL="$(printf '%s\n' "$DEVICES" | awk 'NF { print; exit }')"
fi

check() {
  local label="$1"
  shift
  if "$@"; then printf 'PASS  %s\n' "$label"; else printf 'FAIL  %s\n' "$label"; FAILURES=$((FAILURES + 1)); fi
}

FAILURES=0
OWNER_OUTPUT="$(adb_cmd -s "$SERIAL" shell dumpsys device_policy 2>/dev/null || true)"
PACKAGE_OUTPUT="$(adb_cmd -s "$SERIAL" shell dumpsys package "$PACKAGE" 2>/dev/null || true)"
IDLE_OUTPUT="$(adb_cmd -s "$SERIAL" shell dumpsys deviceidle whitelist 2>/dev/null || true)"
ACTIVITY_OUTPUT="$(adb_cmd -s "$SERIAL" shell dumpsys activity activities 2>/dev/null || true)"
WRITE_SETTINGS_OUTPUT="$(adb_cmd -s "$SERIAL" shell appops get "$PACKAGE" WRITE_SETTINGS 2>/dev/null || true)"
TOP_ACTIVITY="$(grep -m1 -E 'topResumedActivity|mResumedActivity' <<<"$ACTIVITY_OUTPUT" || true)"
PID="$(adb_cmd -s "$SERIAL" shell pidof "$PACKAGE" | tr -d '\r' || true)"

check "release package installed" grep -Fq "Package [$PACKAGE]" <<<"$PACKAGE_OUTPUT"
check "AmahLink is device owner" grep -Fq "$ADMIN_CLASS" <<<"$OWNER_OUTPUT"
check "AmahLink process is running" test -n "$PID"
check "AmahLink is foreground" grep -Fq "$PACKAGE" <<<"$TOP_ACTIVITY"
check "locked kiosk mode is active" grep -Fq "mLockTaskModeState=LOCKED" <<<"$ACTIVITY_OUTPUT"
check "camera permission granted" grep -Eq 'android.permission.CAMERA: granted=true' <<<"$PACKAGE_OUTPUT"
check "microphone permission granted" grep -Eq 'android.permission.RECORD_AUDIO: granted=true' <<<"$PACKAGE_OUTPUT"
check "battery idle exemption present" grep -Fq "$PACKAGE" <<<"$IDLE_OUTPUT"
check "system brightness control allowed" grep -Eq 'WRITE_SETTINGS: (allow|foreground)' <<<"$WRITE_SETTINGS_OUTPUT"

printf '\nNetwork state:\n'
adb_cmd -s "$SERIAL" shell dumpsys connectivity | grep -m2 -E 'WIFI|VALIDATED' || true

if (( FAILURES > 0 )); then
  printf '\n%d verification check(s) failed. Do not deploy this tablet.\n' "$FAILURES" >&2
  exit 1
fi
printf '\nAll automated device checks passed. Manual call, media, Wi-Fi, and reboot tests are still required.\n'
