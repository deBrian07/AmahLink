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

## Manual Acceptance

Full end-to-end scenarios require a Railway deployment, a real Storage Bucket, and the Redmi tablet:

1. Record and schedule a video.
2. Confirm tablet downloads and verifies SHA-256.
3. Turn Wi-Fi off and confirm downloaded scheduled playback.
4. Replace media and confirm old file remains while new file downloads.
5. Send remote play/pause/stop commands.
6. Start a WebRTC call and confirm auto-answer.
7. Reboot tablet and confirm pairing/schedules survive.
