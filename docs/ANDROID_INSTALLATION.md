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

Recommended manual settings:

- Keep tablet plugged in.
- Disable aggressive battery optimization for AmahLink.
- Allow camera and microphone.
- Allow exact alarms if prompted.
- Keep Wi-Fi connected.
- Keep the app open at bedside.

The app restores periodic sync after boot, but Android may restrict automatic foreground launch after reboot. Open the app once after reboot if the home screen is not visible.
