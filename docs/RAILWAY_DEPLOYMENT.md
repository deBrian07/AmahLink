# Railway Deployment

## Services

Create one Railway project with:

1. AmahLink Web service from this repository
2. PostgreSQL
3. Railway Storage Bucket

No Firebase and no LiveKit service are required.

## Environment Variables

Copy `.env.example` into Railway variables and set real values:

- `DATABASE_URL`: Railway PostgreSQL URL
- `APP_URL`: deployed dashboard URL
- `AUTH_SECRET`: random 32+ byte secret
- `ADMIN_EMAIL`: first admin email
- `ADMIN_INITIAL_PASSWORD`: first admin password
- `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`: Railway Storage S3-compatible credentials
- `PAIRING_SECRET`: random secret for pairing-code hashing
- `DEVICE_TOKEN_SECRET`: random secret for device-token hashing
- `ENCRYPTION_KEY`: reserved for future encrypted fields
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
node apps/web/server.js
```

Health check:

```text
/api/health
```

## Migration and Seed

After first deploy:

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
