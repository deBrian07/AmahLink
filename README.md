# AmahLink

AmahLink is a private family companion system for one bedside Android tablet and one family dashboard.

Family members can call the tablet, send recorded video and audio, schedule local playback, and see whether the bedside is occupied. The tablet is a soft kiosk: it survives reboot, works on hospital Wi-Fi, plays downloaded media offline, and blacks out overnight.

Firebase and Google Play are not required. LiveKit Cloud is used only during active calls.

## Repository

- `apps/web`: Next.js dashboard and REST API
- `apps/android`: Kotlin / Jetpack Compose tablet app
- `packages/*`: shared TypeScript contracts and validation

The web app stores metadata in PostgreSQL and media in an S3-compatible bucket. Railway is the documented host; any similar setup works.

## Quick start

```bash
pnpm install
cp .env.example .env
pnpm --filter @amahlink/web prisma generate
pnpm --filter @amahlink/web prisma migrate deploy
pnpm seed:admin
pnpm dev
```

Set `AUTH_SECRET` to a long random value before any real deployment. Changing it invalidates sessions and tablet pairing.

## Android

```bash
cp apps/android/local.properties.example apps/android/local.properties
# Set sdk.dir and AMAHLINK_SERVER_URL
cd apps/android
./gradlew testDebugUnitTest
./gradlew assembleDebug
```

Signed releases need a local keystore. Copy `apps/android/keystore.properties.example` and follow [`docs/RELEASE_SIGNING.md`](docs/RELEASE_SIGNING.md).

```bash
scripts/create-release.sh 1.0.0
```

Redmi kiosk provisioning is documented in [`docs/REDMI_DEPLOYMENT.md`](docs/REDMI_DEPLOYMENT.md).

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- [`docs/API.md`](docs/API.md)
- [`docs/RAILWAY_DEPLOYMENT.md`](docs/RAILWAY_DEPLOYMENT.md)
- [`docs/TESTING.md`](docs/TESTING.md)
- [`docs/PRODUCTION_READINESS.md`](docs/PRODUCTION_READINESS.md)

## Local secrets

These files are gitignored and must not be committed:

- `.env`
- `apps/android/local.properties`
- `apps/android/keystore.properties`
- `apps/android/*.jks`

Do not lose the release keystore. Future APK updates must be signed with the same key.

## License

MIT. See [LICENSE](LICENSE).
