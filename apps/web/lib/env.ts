export function env(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

export function appUrl(): string {
  return env("APP_URL", "http://localhost:3000").replace(/\/$/, "");
}

export function defaultTimezone(): string {
  return env("DEFAULT_TIMEZONE", "Asia/Taipei");
}

export function uploadLimitBytes(mediaType: "VIDEO" | "AUDIO" | "MUSIC" | "IMAGE"): number {
  const key =
    mediaType === "VIDEO"
      ? "MAX_VIDEO_UPLOAD_MB"
      : mediaType === "IMAGE"
        ? "MAX_IMAGE_UPLOAD_MB"
        : "MAX_AUDIO_UPLOAD_MB";
  const fallback = mediaType === "VIDEO" ? 500 : mediaType === "IMAGE" ? 20 : 100;
  const mb = Number(env(key, String(fallback)));
  return mb * 1024 * 1024;
}

export function webRtcIceServers(): Array<Record<string, unknown>> {
  const raw = env("WEBRTC_ICE_SERVERS_JSON", "");
  if (!raw.trim()) return [];
  const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;
  if (!Array.isArray(parsed)) return [];
  return parsed;
}
