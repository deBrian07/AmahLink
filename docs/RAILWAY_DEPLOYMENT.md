# Railway Deployment

## Services

Create one Railway project with:

1. AmahLink Web service from this repository
2. PostgreSQL
3. Railway Storage Bucket

The AmahLink Web service contains both the dashboard pages and the backend `/api/*` routes. Do not create a second API service for the initial deployment.

LiveKit Cloud is used only for active call audio/video transport. Railway continues to host the dashboard, API, authentication, call state, and token generation.

## GitHub Service Setup

Deploy the repository root. In Railway, leave the service root directory blank or set it to `/`.

Do not set the root directory to `apps/web`. The app is a pnpm workspace and the web package depends on files under `packages/*`, so the Docker build needs the full repository context.

It is normal if Railway names the service `@amahlink/web`; that is the package name, not a separate backend/frontend split.

## Environment Variables

Copy `.env.example` into Railway variables and set real values:

- `DATABASE_URL`: Railway PostgreSQL URL
- `APP_URL`: deployed dashboard URL
- `AUTH_SECRET`: optional; set one random value if you want stronger session/token hashing, otherwise leave blank for the private one-family deployment
- `ADMIN_EMAIL`: first admin email
- `ADMIN_INITIAL_PASSWORD`: first admin password
- `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`: Railway Storage S3-compatible credentials
- `STORAGE_FORCE_PATH_STYLE`: set to `false` for current Railway Buckets unless the bucket credentials tab says path-style is required
- `STORAGE_CORS_ORIGINS`: optional comma-separated additional dashboard domains; `APP_URL` is always allowed automatically
- `PAIRING_SECRET`, `DEVICE_TOKEN_SECRET`, `ENCRYPTION_KEY`: optional advanced separation; leave blank for the simple one-family deployment
- `LIVEKIT_URL`: LiveKit Cloud project WebSocket URL, beginning with `wss://`
- `LIVEKIT_API_KEY`: LiveKit project API key; server-side only
- `LIVEKIT_API_SECRET`: LiveKit project API secret; server-side only
- upload limits and Android version variables as shown in `.env.example`

## Build and Start

Railway uses `railway.toml` and `apps/web/Dockerfile`.

Build:

```bash
pnpm --filter @amahlink/web build
```

Start:

```bash
node scripts/start-railway.mjs
```

Health check:

```text
/api/health
```

The health endpoint is intentionally a lightweight liveness check so Railway can start the service before database migrations or storage verification are complete. The Railway startup wrapper starts the web server immediately, then runs Prisma migrations, admin seeding, and idempotent browser-upload CORS configuration in the background.

## Migration and Seed

The Railway startup wrapper runs these automatically. You can also run them manually from a Railway console/terminal if needed:

```bash
pnpm --filter @amahlink/web prisma migrate deploy
pnpm seed:admin
```

## Verification

1. Open `/api/health`.
2. Log into the dashboard.
3. Launch the Android app.
4. Enter the tablet pairing code in the dashboard.
5. Upload or record media.
6. Confirm tablet sync and download status.
7. Start a call and verify both participants join the LiveKit room.

## LiveKit Cloud Setup

1. Create a project at LiveKit Cloud.
2. Open the project settings and copy the project URL, API key, and API secret.
3. Add them to the AmahLink Railway web service as `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`.
4. Redeploy the Railway web service.
5. Build and reinstall the updated Android APK. Existing pairing and cached media are preserved by `adb install -r`.

Never put the LiveKit API secret in the browser or Android configuration. Railway signs short-lived participant tokens for each authorized call.
