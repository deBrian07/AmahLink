# Railway Deployment

## Services

Create one Railway project with:

1. AmahLink Web service from this repository
2. PostgreSQL
3. Railway Storage Bucket

The AmahLink Web service contains both the dashboard pages and the backend `/api/*` routes. Do not create a second API service for the initial deployment.

No Firebase and no LiveKit service are required.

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
- `PAIRING_SECRET`, `DEVICE_TOKEN_SECRET`, `ENCRYPTION_KEY`: optional advanced separation; leave blank for the simple one-family deployment
- `WEBRTC_ICE_SERVERS_JSON`: optional STUN/TURN config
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

The health endpoint is intentionally a lightweight liveness check so Railway can start the service before database migrations or storage verification are complete. The Railway startup wrapper starts the web server immediately, then runs Prisma migrations and admin seeding in the background.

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
