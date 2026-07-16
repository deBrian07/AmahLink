#!/usr/bin/env bash
set -euo pipefail

PACKAGE="com.amahlink.tablet"
ADMIN_COMPONENT="$PACKAGE/.admin.AmahDeviceAdminReceiver"
ADMIN_CLASS="$PACKAGE.admin.AmahDeviceAdminReceiver"
APK="${1:-releases/AmahLink-v1.0.0.apk}"
PREINSTALLED="${AMAHLINK_PREINSTALLED:-0}"

fail() {
  printf 'ERROR: %s\n' "$1" >&2
  exit 1
}

ADB_BIN="${ADB:-$(command -v adb 2>/dev/null || true)}"
if [[ -z "$ADB_BIN" && -x "$HOME/Library/Android/sdk/platform-tools/adb" ]]; then
  ADB_BIN="$HOME/Library/Android/sdk/platform-tools/adb"
fi
[[ -x "$ADB_BIN" ]] || fail "adb was not found. Install Android SDK Platform Tools or set ADB=/path/to/adb."
adb_cmd() { "$ADB_BIN" "$@"; }
[[ -f "$APK" ]] || fail "APK not found: $APK"

DEVICES="$(adb_cmd devices | awk 'NR > 1 && $2 == "device" { print $1 }')"
if [[ -n "${ANDROID_SERIAL:-}" ]]; then
  grep -Fxq "$ANDROID_SERIAL" <<<"$DEVICES" || fail "ANDROID_SERIAL is not connected: $ANDROID_SERIAL"
  SERIAL="$ANDROID_SERIAL"
else
  DEVICE_COUNT="$(printf '%s\n' "$DEVICES" | awk 'NF { count++ } END { print count + 0 }')"
  [[ "$DEVICE_COUNT" -eq 1 ]] || fail "Connect exactly one unlocked Android device or set ANDROID_SERIAL."
  SERIAL="$(printf '%s\n' "$DEVICES" | awk 'NF { print; exit }')"
fi
MODEL="$(adb_cmd -s "$SERIAL" shell getprop ro.product.model | tr -d '\r')"
API="$(adb_cmd -s "$SERIAL" shell getprop ro.build.version.sdk | tr -d '\r')"
printf 'Provisioning %s (API %s, serial %s)\n' "$MODEL" "$API" "$SERIAL"

[[ "$API" =~ ^[0-9]+$ ]] || fail "Could not read Android API level."
(( API >= 26 )) || fail "AmahLink requires Android 8.0 (API 26) or newer."

if [[ "$PREINSTALLED" == "1" ]]; then
  adb_cmd -s "$SERIAL" shell pm path "$PACKAGE" >/dev/null 2>&1 || fail "AmahLink is not installed. Open the APK from Downloads on the tablet first."
  printf 'Using the AmahLink release already installed through the tablet package installer.\n'
else
  adb_cmd -s "$SERIAL" install -r "$APK"
fi

PACKAGE_OUTPUT="$(adb_cmd -s "$SERIAL" shell dumpsys package "$PACKAGE" 2>/dev/null || true)"
grep -Fq "DEBUGGABLE" <<<"$PACKAGE_OUTPUT" && fail "The installed APK is debuggable. Provision only the signed release APK."

OWNER_OUTPUT="$(adb_cmd -s "$SERIAL" shell dumpsys device_policy 2>/dev/null || true)"
if ! grep -Fq "$ADMIN_CLASS" <<<"$OWNER_OUTPUT"; then
  printf 'Setting AmahLink as device owner...\n'
  if ! adb_cmd -s "$SERIAL" shell dpm set-device-owner "$ADMIN_COMPONENT"; then
    fail "Device-owner setup failed. Factory-reset the tablet, complete setup without adding accounts or a screen lock, re-enable USB debugging, then run this script again."
  fi
fi

adb_cmd -s "$SERIAL" shell pm grant "$PACKAGE" android.permission.CAMERA
adb_cmd -s "$SERIAL" shell pm grant "$PACKAGE" android.permission.RECORD_AUDIO
if (( API >= 33 )); then
  adb_cmd -s "$SERIAL" shell pm grant "$PACKAGE" android.permission.POST_NOTIFICATIONS
fi

adb_cmd -s "$SERIAL" shell appops set "$PACKAGE" SCHEDULE_EXACT_ALARM allow || true
adb_cmd -s "$SERIAL" shell appops set "$PACKAGE" WRITE_SETTINGS allow || true
adb_cmd -s "$SERIAL" shell dumpsys deviceidle whitelist "+$PACKAGE" >/dev/null
adb_cmd -s "$SERIAL" shell settings put global stay_on_while_plugged_in 7
adb_cmd -s "$SERIAL" shell am force-stop "$PACKAGE"
adb_cmd -s "$SERIAL" shell monkey -p "$PACKAGE" -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 3

OWNER_OUTPUT="$(adb_cmd -s "$SERIAL" shell dumpsys device_policy 2>/dev/null || true)"
PID="$(adb_cmd -s "$SERIAL" shell pidof "$PACKAGE" | tr -d '\r' || true)"
ACTIVITY_OUTPUT="$(adb_cmd -s "$SERIAL" shell dumpsys activity activities 2>/dev/null || true)"
TOP_ACTIVITY="$(grep -m1 -E 'topResumedActivity|mResumedActivity' <<<"$ACTIVITY_OUTPUT" || true)"

grep -Fq "$ADMIN_CLASS" <<<"$OWNER_OUTPUT" || fail "AmahLink is not registered as device owner."
[[ -n "$PID" ]] || fail "AmahLink did not remain running after launch."
grep -Fq "$PACKAGE" <<<"$TOP_ACTIVITY" || fail "AmahLink is not the foreground activity."
HOME_OUTPUT="$(adb_cmd -s "$SERIAL" shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null || true)"
grep -Fq "$PACKAGE/.MainActivity" <<<"$HOME_OUTPUT" || fail "AmahLink is not the device's Home app."
grep -Fq "mLockTaskModeState=NONE" <<<"$ACTIVITY_OUTPUT" || fail "Hard lock-task mode is still active and would block Wi-Fi Quick Settings."

printf '\nProvisioning checks passed.\n'
printf '  Model: %s\n' "$MODEL"
printf '  Android API: %s\n' "$API"
printf '  AmahLink PID: %s\n' "$PID"
printf '  Device owner: yes\n'
printf '  Foreground Home kiosk: yes\n'
printf '\nLeave USB connected and complete the physical acceptance checklist in docs/REDMI_DEPLOYMENT.md.\n'
