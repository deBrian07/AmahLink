# Architecture

AmahLink is a monorepo with one Railway-hosted web service and one manually installed Android app.

```text
Family browser
  -> Railway Next.js dashboard/API
  -> PostgreSQL metadata
  -> Railway Storage Bucket media
  -> Android tablet polling/sync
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

Per the current product preference, calls do not use LiveKit. Railway stores call sessions and WebRTC signaling messages. Browser and tablet exchange SDP/ICE through REST polling and send media directly over WebRTC.

This is the simplest architecture, but NAT traversal is not guaranteed on every hospital/mobile network. If direct calls fail, configure `WEBRTC_ICE_SERVERS_JSON` with STUN/TURN servers. The rest of the system remains Railway-hosted.
