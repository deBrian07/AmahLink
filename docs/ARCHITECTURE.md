# Architecture

AmahLink is a monorepo with one Railway-hosted web service and one manually installed Android app.

```text
Family browser
  -> Railway Next.js dashboard/API
  -> PostgreSQL metadata
  -> Railway Storage Bucket media
  -> Android tablet polling/sync
  -> LiveKit Cloud during active calls only
```

## Web

The Next.js app provides the dashboard and REST API in one Railway service. Authentication uses a single seeded admin account, bcrypt password hashing, HTTP-only session cookies, CSRF headers for dashboard mutations, and login rate limiting.

Media uploads are direct-to-bucket:

1. Browser requests `/api/uploads/presign`.
2. API validates type, extension, size, and ownership.
3. Browser uploads directly to Railway Storage.
4. Browser calls `/api/uploads/complete`.
5. API creates a versioned media record and bumps tablet manifest revisions.

## Tablet

The Android app stores pairing credentials in DataStore, media metadata/schedules in Room, and downloaded media in app-private storage. Sync uses small JSON requests and downloads only active changed media versions. Downloads use temporary files, size checks, SHA-256 verification, and atomic rename into active storage.

## Calls

Railway authorizes the family user and tablet, creates the call session, dispatches START_CALL and END_CALL commands, and signs short-lived participant tokens. The browser and tablet then join the same LiveKit Cloud room for encrypted audio/video transport.

LiveKit manages WebRTC negotiation, TURN fallback, network changes, and reconnection. Camera and microphone remain enabled only while the call room is active. No call recording is enabled.
