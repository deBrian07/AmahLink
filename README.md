# AmahLink

AmahLink is a private family companion system for one bedside Android tablet and one responsive family dashboard.

The implementation uses:

- `apps/web`: Next.js dashboard and REST API for Railway
- `apps/android`: Kotlin / Jetpack Compose Android tablet app
- `packages/*`: shared TypeScript contracts and validation
- Railway PostgreSQL and Railway Storage Bucket
- Railway-authorized calls with LiveKit Cloud audio/video transport

Firebase and Google Play are not required. LiveKit Cloud is used only during active calls.

## Quick Start

```bash
pnpm install
cp .env.example .env
pnpm --filter @amahlink/web prisma generate
pnpm --filter @amahlink/web prisma migrate deploy
pnpm seed:admin
pnpm dev
```

For Android:

```bash
cd apps/android
./gradlew testDebugUnitTest
./gradlew assembleDebug assembleRelease
```

Built APK artifacts are copied by:

```bash
scripts/create-release.sh 1.0.0
```

For the one-time Redmi kiosk installation and physical acceptance process, follow [`docs/REDMI_DEPLOYMENT.md`](docs/REDMI_DEPLOYMENT.md). The USB workflow is:

```bash
scripts/provision-redmi.sh releases/AmahLink-v1.0.0.apk
scripts/verify-redmi.sh
```

## Current Verification

- Web TypeScript: passed
- Web tests: passed
- Web production build: passed with a local build-time `DATABASE_URL`
- Android unit tests: passed
- Android debug APK: built
- Android signed release APK: built
- Android release lint: passed

## Important Local Files

These files are intentionally ignored:

- `apps/android/local.properties`
- `apps/android/keystore.properties`
- `apps/android/amahlink-release.jks`

Do not lose the release keystore. Future APK updates must be signed with the same key.
