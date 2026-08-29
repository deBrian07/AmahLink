# Redmi Pad SE 8.7 Deployment

This is the final one-time setup for the hospital tablet. Do not hand over the tablet until every automated and manual check below passes on the physical Redmi using the hospital Wi-Fi.

## What Dedicated Mode Provides

When AmahLink is installed as the Android device owner, it:

- opens after a reboot;
- stays as the device-owner default Home app and reopens after reboot or Home;
- removes the lock screen and blocks uninstall while retaining Wi-Fi and browser access;
- keeps Wi-Fi and the app awake while plugged in;
- automatically grants camera, microphone, and notification permissions;
- uses a watchdog alarm to reopen the activity if it is unexpectedly removed;
- keeps downloaded media and schedules working without Railway.

This does not provide remote shell access. The dashboard can call, sync, play, stop, inspect heartbeat status, and unpair the tablet. No Android app can guarantee recovery from failed hardware, a dead battery, an expired captive-portal login, or a broken operating-system update without someone physically present.

## Before Provisioning

1. Back up `apps/android/amahlink-release.jks` and its passwords in two secure places. Every future APK must use this same key.
2. Confirm the release build contains your deployed dashboard URL in `apps/android/local.properties`:

   ```properties
   AMAHLINK_SERVER_URL=https://your-domain.up.railway.app
   ```

3. Build and package the release APK:

   ```bash
   cd apps/android
   ./gradlew clean testDebugUnitTest lintRelease assembleRelease
   cd ../..
   scripts/create-release.sh 1.0.0
   ```

4. Factory-reset the Redmi. Device-owner provisioning only works on an unprovisioned device. During Android setup, do not add a Google/Xiaomi account and do not set a PIN, pattern, fingerprint, or face unlock.
5. Connect to Wi-Fi, enable Developer options and USB debugging, connect USB-C to the Mac, and approve this Mac's debugging key.

## Install Through USB-C

From the repository root:

```bash
scripts/provision-redmi.sh releases/AmahLink-v1.0.0.apk
scripts/verify-redmi.sh
```

The provisioning script stops with an error unless the release package is running in the foreground and is confirmed as device owner. A debug APK cannot update the release app because its package ID and signature differ.

If HyperOS blocks `adb install` behind a Xiaomi-account requirement, copy the verified release APK to the tablet, open it from **Downloads**, approve the ordinary Android package installer, then run:

```bash
AMAHLINK_PREINSTALLED=1 scripts/provision-redmi.sh releases/AmahLink-v1.0.0.apk
scripts/verify-redmi.sh
```

The script still rejects a debuggable build, configures device-owner Home mode, enables system-brightness control, and runs the same foreground checks.

## Redmi And Hospital Wi-Fi Settings

Before disconnecting USB:

1. In HyperOS battery settings, set AmahLink to **No restrictions** and enable **Autostart** if those controls remain visible. Device-owner mode and the ADB idle exemption are already configured, but Xiaomi settings should agree.
2. Disable automatic HyperOS system updates. Only update the OS while the tablet is physically available for another full acceptance test.
3. Save the hospital Wi-Fi with auto-connect enabled. For that network, use the tablet device MAC instead of a randomized MAC if hospital IT can allowlist it.
4. Ask hospital IT to exempt the tablet MAC from the captive portal or issue a long-lived managed-device login. Do not depend on browser form automation: portal pages, credentials, consent prompts, and certificates can change, and Android deliberately isolates captive-portal sign-in.
5. Confirm hardware volume keys still adjust call and media volume while AmahLink is in kiosk mode.

AmahLink uses a soft kiosk because Android intentionally disables Quick Settings in hard lock-task mode. The Android status bar remains visible; swipe down from its top-right edge to reach Wi-Fi controls. The two small controls at the top right of AmahLink also open the Wi-Fi panel and Chrome directly. **Chrome** resumes its existing task and tab instead of creating another tab. When Android reports a new captive network, AmahLink brings Chrome forward once so the saved hospital-login tab can be used. After login, pressing Home returns to AmahLink because it is the managed Home app.

The dashboard's volume and brightness sliders control Android system settings. Its optional daily volume window also runs offline and restores the prior volume at the end of the configured period. Test immediate volume, immediate brightness, scheduled volume entry, and scheduled volume restoration before handoff.

## Copy A Local Music Folder

Large music collections can stay off Railway Storage. AmahLink copies the MP3 files through USB-C, verifies every file on the tablet, and registers only playlist metadata with Railway:

```bash
scripts/send-local-playlist.sh /path/to/music-folder "Playlist title"
```

The script sends audio files first and `manifest.json` last. The manifest contains file sizes, durations, and SHA-256 checksums. The tablet does not show the playlist on the dashboard until all files pass verification. The dashboard then offers **Play in order** and **Shuffle** under **Play something now**. Keep a backup of the source folder: these tracks are local to this tablet and are not stored in Railway.

## Overnight Display

By default, from 20:00 until 08:45 in `Asia/Taipei`, AmahLink shows a completely black, touch-blocking screen and sets app-window brightness to minimum. It intentionally keeps the Android activity, CPU scheduling, Wi-Fi lock, local alarms, and pairing state active. The dashboard can change both times. The tablet persists the schedule locally, so it remains active without Railway. At the configured end time the normal two-button screen returns without an unlock step. The dashboard always provides a **Wake tablet** control. That control temporarily restores the two nurse buttons; it becomes **Resume night screen** until the configured end time, when the override automatically clears.

Incoming calls override the black screen so the automatic-answer workflow still works. This implementation does not call Android's screen lock or power-off APIs because an unattended third-party app cannot reliably wake and unlock every Xiaomi firmware version afterward.

## Physical Acceptance Test

Run these tests on the actual Redmi, not only the emulator:

1. Pair it to the Railway dashboard and confirm battery, storage, version, and presence updates.
2. Tap both bedside buttons and confirm the dashboard changes within one heartbeat cycle.
3. Place five calls from a second physical device. Confirm automatic answer, two-way audio/video, end from both sides, and a return to the home screen every time.
4. Upload a short video and audio file, sync, then disable Wi-Fi and confirm both play locally.
5. Create a schedule five minutes ahead, disable Wi-Fi, and confirm it starts from local storage.
6. Restore Wi-Fi and confirm heartbeat and sync recover without reopening AmahLink.
7. Reboot while plugged in. Do not touch the screen. Confirm AmahLink opens as Home, remains paired, reconnects, and resumes heartbeat.
8. Leave it running and charging for at least 48 hours. Check Railway status several times and complete at least one call each day.
9. Temporarily change the emulator/device clock around 20:00 and 08:45, or run a final overnight test, and verify the black screen enters and exits without unlocking.
10. From the dashboard, change system volume and brightness and confirm both on the Redmi. Enable a short daily volume window and confirm it applies and restores the prior volume.
11. Run `scripts/verify-redmi.sh` once more immediately before handoff.
12. Swipe down from the top-right, open Wi-Fi, then return to AmahLink. Open **Chrome**, confirm it loads, and press Home to confirm AmahLink returns immediately.

Any failure blocks hospital deployment. Save Android `logcat`, Railway logs, exact steps, and timestamps, fix the cause, and restart the complete checklist.

## Future APK Updates

Do not rely on remote automatic updates. The safe update procedure is physical USB access with the same signing key:

```bash
adb install -r releases/AmahLink-v1.1.0.apk
scripts/verify-redmi.sh
```

Android replaces an APK atomically and preserves app data when the application ID and signing key are unchanged. Even so, repeat the full physical acceptance test before returning an updated tablet to the hospital.
