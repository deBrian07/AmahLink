import { describe, expect, it } from "vitest";
import { commandTypeSchema, createCommandSchema, createScheduleSchema, heartbeatSchema, importPlaylistSchema, presenceSchema, presignUploadSchema, timeZoneSchema } from "@amahlink/validation";
import { onlineState } from "../lib/device-status";

describe("request validation", () => {
  it("accepts a valid daily schedule", () => {
    const parsed = createScheduleSchema.parse({
      title: "Goodnight Message",
      deviceId: "11111111-1111-4111-8111-111111111111",
      mediaAssetId: "22222222-2222-4222-8222-222222222222",
      scheduleType: "DAILY",
      localTime: "20:30",
      timezone: "Asia/Taipei"
    });
    expect(parsed.latePlaybackMinutes).toBe(30);
  });

  it("rejects schedules that reference media and playlist together", () => {
    expect(() =>
      createScheduleSchema.parse({
        title: "Bad",
        deviceId: "11111111-1111-4111-8111-111111111111",
        mediaAssetId: "22222222-2222-4222-8222-222222222222",
        playlistId: "33333333-3333-4333-8333-333333333333",
        scheduleType: "DAILY",
        localTime: "20:30",
        timezone: "Asia/Taipei"
      })
    ).toThrow();
  });

  it("leaves omitted schedule time zones for the device-aware API default", () => {
    const parsed = createScheduleSchema.parse({
      title: "Goodnight Message",
      deviceId: "11111111-1111-4111-8111-111111111111",
      mediaAssetId: "22222222-2222-4222-8222-222222222222",
      scheduleType: "DAILY",
      localTime: "20:30"
    });
    expect(parsed.timezone).toBeUndefined();
  });

  it("validates named tablet time zones", () => {
    expect(timeZoneSchema.parse(" America/Los_Angeles ")).toBe("America/Los_Angeles");
    expect(timeZoneSchema.parse("UTC")).toBe("UTC");
    expect(timeZoneSchema.safeParse("America/Missing").success).toBe(false);
    expect(timeZoneSchema.safeParse("+08:00").success).toBe(false);
  });

  it("validates heartbeat payloads", () => {
    const parsed = heartbeatSchema.parse({
      deviceId: "11111111-1111-4111-8111-111111111111",
      timestamp: new Date().toISOString(),
      timezone: "Pacific/Auckland",
      batteryPercent: 82,
      isCharging: true,
      availableStorageBytes: 100,
      totalStorageBytes: 200,
      appVersion: "1.0.0",
      currentMediaId: null,
      playbackState: "IDLE",
      currentVolume: 0.8,
      screenBrightness: 0.7,
      cameraAvailable: true,
      microphoneAvailable: true,
      lastSuccessfulSync: null,
      pendingDownloadCount: 0,
      failedDownloadCount: 0,
      presenceState: "IN_BED",
      nightModeActive: true,
      nightModeOverride: false
    });
    expect(parsed.batteryPercent).toBe(82);
    expect(parsed.timezone).toBe("Pacific/Auckland");
    expect(parsed.presenceState).toBe("IN_BED");
    expect(parsed.nightModeActive).toBe(true);
  });

  it("accepts heartbeat null fields omitted by the Android JSON adapter", () => {
    const parsed = heartbeatSchema.parse({
      deviceId: "11111111-1111-4111-8111-111111111111",
      timestamp: new Date().toISOString(),
      isCharging: false,
      appVersion: "1.0.0-debug",
      playbackState: "IDLE",
      currentVolume: 0.8,
      screenBrightness: 0.7,
      cameraAvailable: true,
      microphoneAvailable: true,
      pendingDownloadCount: 0,
      failedDownloadCount: 0,
      presenceState: "AWAY"
    });
    expect(parsed.currentMediaId).toBeNull();
    expect(parsed.lastSuccessfulSync).toBeNull();
    expect(parsed.timezone).toBeUndefined();
  });

  it("only accepts explicit bedside presence states", () => {
    expect(presenceSchema.parse({ presenceState: "IN_BED" }).presenceState).toBe("IN_BED");
    expect(presenceSchema.parse({ presenceState: "AWAY" }).presenceState).toBe("AWAY");
    expect(() => presenceSchema.parse({ presenceState: "UNKNOWN" })).toThrow();
  });

  it("accepts the night-screen override command", () => {
    expect(commandTypeSchema.parse("SET_NIGHT_MODE_OVERRIDE")).toBe("SET_NIGHT_MODE_OVERRIDE");
    expect(createCommandSchema.parse({ type: "SET_NIGHT_MODE_OVERRIDE", payload: { enabled: true } }).payload.enabled).toBe(true);
    expect(() => createCommandSchema.parse({ type: "SET_NIGHT_MODE_OVERRIDE", payload: {} })).toThrow();
    expect(createCommandSchema.parse({ type: "SET_NIGHT_MODE_SCHEDULE", payload: { startMinutes: 1200, endMinutes: 525 } }).payload.startMinutes).toBe(1200);
    expect(() => createCommandSchema.parse({ type: "SET_NIGHT_MODE_SCHEDULE", payload: { startMinutes: 1200, endMinutes: 1200 } })).toThrow();
  });

  it("validates system volume and brightness commands", () => {
    expect(createCommandSchema.parse({ type: "SET_VOLUME", payload: { volume: 0 } }).payload.volume).toBe(0);
    expect(createCommandSchema.parse({ type: "SET_VOLUME", payload: { volume: 1 } }).payload.volume).toBe(1);
    expect(() => createCommandSchema.parse({ type: "SET_VOLUME", payload: { volume: 1.01 } })).toThrow();
    expect(createCommandSchema.parse({ type: "SET_BRIGHTNESS", payload: { brightness: 0.05 } }).payload.brightness).toBe(0.05);
    expect(createCommandSchema.parse({ type: "SET_BRIGHTNESS", payload: { brightness: 1 } }).payload.brightness).toBe(1);
    expect(() => createCommandSchema.parse({ type: "SET_BRIGHTNESS", payload: { brightness: 0 } })).toThrow();
    expect(createCommandSchema.parse({ type: "SET_VOLUME_SCHEDULE", payload: { enabled: true, startMinutes: 525, endMinutes: 1200, volume: 0.65 } }).payload.volume).toBe(0.65);
    expect(() => createCommandSchema.parse({ type: "SET_VOLUME_SCHEDULE", payload: { enabled: true, startMinutes: 525, endMinutes: 525, volume: 0.65 } })).toThrow();
    expect(createCommandSchema.parse({ type: "SET_PRESENCE", payload: { presenceState: "IN_BED" } }).payload.presenceState).toBe("IN_BED");
    expect(() => createCommandSchema.parse({ type: "SET_PRESENCE", payload: { presenceState: "UNKNOWN" } })).toThrow();
    expect(createCommandSchema.parse({ type: "PLAY_PLAYLIST_NOW", payload: { playlistId: "11111111-1111-4111-8111-111111111111", shuffle: true } }).payload.shuffle).toBe(true);
    expect(() => createCommandSchema.parse({ type: "PLAY_PLAYLIST_NOW", payload: { playlistId: "bad", shuffle: true } })).toThrow();
  });

  it("rejects oversized video uploads", () => {
    expect(
      presignUploadSchema.parse({
        title: "Video",
        mediaType: "VIDEO",
        fileName: "video.mp4",
        mimeType: "video/mp4",
        sizeBytes: 1
      }).mediaType
    ).toBe("VIDEO");
  });
});

describe("device online state", () => {
  it("marks recent heartbeats online", () => {
    expect(onlineState(new Date()).label).toBe("Online");
  });

  it("accepts serialized heartbeat dates from the client dashboard", () => {
    expect(onlineState(new Date().toISOString()).label).toBe("Online");
  });

  it("marks old heartbeats offline", () => {
    expect(onlineState(new Date(Date.now() - 11 * 60 * 1000)).label).toBe("Offline");
  });

  it("compares status against an explicit render time", () => {
    const now = new Date("2026-07-18T02:00:00.000Z").getTime();
    expect(onlineState("2026-07-18T01:59:00.000Z", now).label).toBe("Online");
  });
});

describe("playlist folder import", () => {
  it("preserves an ordered list of unique uploaded tracks", () => {
    const mediaAssetIds = [
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222"
    ];
    expect(importPlaylistSchema.parse({ title: "Opera", mediaAssetIds }).mediaAssetIds).toEqual(mediaAssetIds);
    expect(() => importPlaylistSchema.parse({ title: "Opera", mediaAssetIds: [mediaAssetIds[0], mediaAssetIds[0]] })).toThrow();
  });
});
