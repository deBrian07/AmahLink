# Testing

## Web

```bash
pnpm install
pnpm --filter @amahlink/web prisma generate
pnpm typecheck
pnpm test
```

Production build:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/amahlink pnpm --filter @amahlink/web build
```

The dummy build URL is only for build-time Prisma Client instantiation. Runtime needs the real Railway `DATABASE_URL`.

## Android

```bash
cd apps/android
./gradlew testDebugUnitTest
./gradlew assembleDebug assembleRelease
```

Current Android unit tests cover:

- Manifest comparison
- Retry backoff
- Playback priority
- Timezone schedule calculation
- Late playback helper logic

## Android Studio Emulator

1. Open Android Studio and choose **Open**.
2. Select the `apps/android` folder, not the repository root.
3. Let the Gradle sync finish.
4. Open **Tools > Device Manager** and create a landscape tablet emulator. A Pixel Tablet using API 35 is a good default.
5. In `apps/android/local.properties`, add one of these server settings:

   ```properties
   # Use the deployed Railway app:
   AMAHLINK_SERVER_URL=https://your-domain.up.railway.app

   # Or use the web app running on this computer:
   # AMAHLINK_SERVER_URL=http://10.0.2.2:3000
   ```

   `10.0.2.2` is the Android emulator's address for the host computer. Do not use `localhost` from the emulator.

6. Select the `app` run configuration and press **Run**.
7. Grant camera, microphone, and notification permissions. The emulator will show a six-digit pairing code.
8. Open the dashboard in a browser, go to **Setup**, enter the code, and pair the emulator.
9. Verify the tablet shows only the two large presence buttons. Tap each button and confirm the Home tab updates to **Grandma is in bed** or **Grandma is away from bed** after the heartbeat request completes.
10. Tap the small heart five times and enter PIN `2468` to verify hidden administrator access.

For media testing, upload a short MP4, sync the emulator, turn off its Wi-Fi in emulator settings, and trigger or wait for playback. The downloaded file should still play locally.

For call testing, the Android emulator's virtual camera and microphone are enough to verify signaling and auto-answer. Use a real tablet and a second physical device for the final audio feedback and hospital Wi-Fi test.

## Manual Acceptance

Full end-to-end scenarios require a Railway deployment, a real Storage Bucket, and the Redmi tablet:

1. Record and schedule a video.
2. Confirm tablet downloads and verifies SHA-256.
3. Turn Wi-Fi off and confirm downloaded scheduled playback.
4. Replace media and confirm old file remains while new file downloads.
5. Send remote play/pause/stop commands.
6. Start a LiveKit call and confirm auto-answer.
7. Reboot tablet and confirm pairing/schedules survive.

Before hospital handoff, complete every physical-device check in [REDMI_DEPLOYMENT.md](REDMI_DEPLOYMENT.md). Emulator tests do not validate Xiaomi boot behavior, captive-portal retention, camera orientation, speaker feedback, thermal behavior, or 48-hour stability.
