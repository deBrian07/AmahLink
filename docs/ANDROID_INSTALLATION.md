# Android Installation

The app ID is:

```text
com.amahlink.tablet
```

Install debug APK:

```bash
adb install releases/AmahLink-v1.0.0-debug.apk
```

Install signed release APK:

```bash
adb install releases/AmahLink-v1.0.0.apk
```

Update later with the same signing key:

```bash
adb install -r releases/AmahLink-v1.1.0.apk
```

## First Launch

1. Install the APK.
2. Open AmahLink on the tablet.
3. Grant camera and microphone permissions.
4. The tablet displays a six-digit code.
5. Dad enters the code in the dashboard.
6. The tablet stores its device token and enters home mode.

## Redmi Pad SE 8.7 Setup

For the production dedicated-device procedure, use [REDMI_DEPLOYMENT.md](REDMI_DEPLOYMENT.md) and `scripts/provision-redmi.sh`. The steps below describe ordinary sideloading only and do not create a managed Home kiosk.

Complete this setup once before leaving the tablet at the hospital:

- Keep tablet plugged in.
- Set AmahLink battery usage to unrestricted and enable Xiaomi/HyperOS autostart for AmahLink.
- Allow camera and microphone.
- Allow exact alarms if prompted.
- Save the hospital Wi-Fi network with auto-connect enabled. If hospital IT uses device allowlisting, set that network to use the tablet's device MAC instead of a randomized MAC.
- Ask hospital IT for a long-lived bedside-device login or captive-portal exception. AmahLink cannot renew an expired hospital web-login session by itself.
- Remove the lock-screen PIN if hospital policy allows it; Android cannot pass a lock screen after a reboot.
- Keep AmahLink open and use Android screen pinning if staff should not be able to leave the app accidentally.
- Arrange Android/HyperOS system updates only when a family member can verify Wi-Fi and AmahLink afterward.
- Perform one controlled reboot and one Wi-Fi interruption test before deployment.

While its bedside screen is open, AmahLink keeps the display awake, holds a high-performance Wi-Fi lock, retries failed background work with exponential backoff, and immediately synchronizes after connectivity returns. Production provisioning installs AmahLink as device owner and the default Home app, removes the keyguard, preserves status-shade Wi-Fi and captive-portal access, and verifies foreground startup.

## Replacing The Tablet

1. Sign into the dashboard and open **Setup**.
2. Select **Unpair tablet** and confirm.
3. Start AmahLink on the replacement tablet.
4. Enter its six-digit code in **Setup**.

The old credential is revoked immediately. The old tablet returns to pairing mode the next time it reaches Railway. Existing schedules move to the replacement bedside tablet, which downloads and verifies its own fresh local media copies.
