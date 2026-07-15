# API

All JSON responses use:

```json
{ "ok": true, "data": {} }
```

Errors use:

```json
{ "ok": false, "error": { "message": "..." } }
```

Dashboard mutations require the session cookie and `x-csrf-token` matching the readable `amahlink_csrf` cookie. Tablet endpoints require `Authorization: Bearer <deviceToken>`.

## Authentication

- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/session`
- `POST /api/auth/change-password`

## Pairing

- `POST /api/tablet/pairing/start`: tablet requests a code and pending token
- `GET /api/tablet/pairing/status`: tablet polls until Dad claims code
- `POST /api/pairing/claim`: dashboard enters tablet code
- `POST /api/pairing/create`: dashboard-created fallback code
- `POST /api/tablet/pair`: fallback tablet manual code entry
- `POST /api/devices/:id/unpair`
- `POST /api/tablet/unpair`: hidden tablet settings unpair using the device credential

## Devices and Heartbeat

- `GET /api/devices`
- `GET /api/devices/:id`
- `PATCH /api/devices/:id`
- `GET /api/devices/:id/status`
- `POST /api/tablet/heartbeat`

## Sync

- `GET /api/tablet/sync?revision=18`
- `POST /api/tablet/sync/report`
- `POST /api/tablet/media-status`
- `POST /api/tablet/local-import`: register a checksum-verified playlist copied to the tablet over USB

## Media and Uploads

- `GET /api/media`
- `POST /api/media`
- `GET /api/media/:id`
- `PATCH /api/media/:id`
- `DELETE /api/media/:id`
- `POST /api/media/:id/replace`
- `GET /api/media/:id/preview-url`
- `POST /api/uploads/presign`
- `POST /api/uploads/complete`

## Playlists and Schedules

- `GET /api/playlists`
- `POST /api/playlists`
- `GET /api/playlists/:id`
- `PATCH /api/playlists/:id`
- `DELETE /api/playlists/:id`
- `POST /api/playlists/:id/items`
- `PATCH /api/playlists/:id/items/reorder`
- `DELETE /api/playlists/:id/items/:itemId`
- `GET /api/schedules`
- `POST /api/schedules`
- `GET /api/schedules/:id`
- `PATCH /api/schedules/:id`
- `DELETE /api/schedules/:id`
- `POST /api/schedules/:id/enable`
- `POST /api/schedules/:id/disable`

## Commands

- `POST /api/devices/:id/commands`
- `GET /api/tablet/commands`
- `POST /api/tablet/commands/:id/ack`
- `POST /api/tablet/commands/:id/start`
- `POST /api/tablet/commands/:id/complete`
- `POST /api/tablet/commands/:id/fail`

`SET_NIGHT_MODE_OVERRIDE` uses `{ "enabled": true }` to temporarily show the bedside buttons during the nightly blackout, or `{ "enabled": false }` to immediately resume the black screen. The tablet clears the temporary override when the configured night period ends.

`SET_NIGHT_MODE_SCHEDULE` uses `{ "startMinutes": 1200, "endMinutes": 525 }`, where values are minutes after midnight in `Asia/Taipei`. The tablet persists the schedule locally and applies it while offline.

`SET_VOLUME` uses `{ "volume": 0.7 }`. `SET_BRIGHTNESS` uses `{ "brightness": 0.7 }`; brightness is limited to 5-100% to prevent an accidental black screen. Both values are normalized from `0` to `1` and change Android system settings, not only the app window.

`SET_VOLUME_SCHEDULE` uses `{ "enabled": true, "startMinutes": 525, "endMinutes": 1200, "volume": 0.65 }`. The tablet applies this daily Taipei-time call/audio volume locally and restores the previous system volume when the window ends.

`SET_PRESENCE` uses `{ "presenceState": "IN_BED" }` or `{ "presenceState": "AWAY" }`. The tablet persists the dashboard override locally, changes its selected bedside button, and reports the confirmed state back immediately.

`PLAY_PLAYLIST_NOW` uses `{ "playlistId": "uuid", "shuffle": false }`. The optional `shuffle` value overrides the playlist default for that playback only.

## Calls

- `POST /api/calls`
- `GET /api/calls/:id`
- `POST /api/calls/:id/answer`
- `POST /api/calls/:id/end`
- `POST /api/calls/:id/token`: authenticated dashboard LiveKit join credentials

The tablet receives its LiveKit join credentials from `POST /api/calls/:id/answer`. Legacy signal routes remain database-compatible but are not used by current clients.

## Android Releases

- `GET /api/tablet/app-version`
- `GET /api/admin/android-releases`
- `POST /api/admin/android-releases`
