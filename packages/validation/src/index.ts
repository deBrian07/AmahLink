import { z } from "zod";

export const uuidSchema = z.uuid();
export const emailSchema = z.email().max(254).transform((value) => value.toLowerCase());
export const passwordSchema = z.string().min(10).max(200);
export const timeZoneSchema = z.string().trim().min(1).max(80).refine((value) => {
  if (!/^[a-z][a-z0-9_+/-]*$/i.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, "Invalid IANA time zone");

export const mediaTypeSchema = z.enum(["VIDEO", "AUDIO", "MUSIC", "IMAGE"]);
export const scheduleTypeSchema = z.enum(["ONE_TIME", "DAILY", "WEEKLY"]);
export const commandTypeSchema = z.enum([
  "PLAY_MEDIA_NOW",
  "PLAY_PLAYLIST_NOW",
  "PAUSE",
  "RESUME",
  "STOP",
  "SET_VOLUME",
  "SET_BRIGHTNESS",
  "SYNC_NOW",
  "REFRESH_STATUS",
  "START_CALL",
  "END_CALL",
  "SET_NIGHT_MODE_OVERRIDE",
  "SET_NIGHT_MODE_SCHEDULE",
  "SET_VOLUME_SCHEDULE",
  "SET_PRESENCE"
]);
export const repeatModeSchema = z.enum(["NONE", "ONE", "ALL"]);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200)
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema
});

export const createPairingCodeSchema = z.object({
  deviceName: z.string().trim().min(1).max(120).default("Grandma's Bedside Tablet"),
  location: z.string().trim().min(1).max(120).default("Hospital bedside"),
  deviceType: z.enum(["BEDSIDE_TABLET", "WHEELCHAIR_TABLET", "OTHER"]).default("BEDSIDE_TABLET")
});

export const tabletPairSchema = z.object({
  pairingCode: z.string().regex(/^\d{6}$/),
  deviceName: z.string().trim().min(1).max(120).default("Grandma's Bedside Tablet"),
  location: z.string().trim().min(1).max(120).default("Hospital bedside"),
  deviceType: z.enum(["BEDSIDE_TABLET", "WHEELCHAIR_TABLET", "OTHER"]).default("BEDSIDE_TABLET"),
  appVersion: z.string().trim().min(1).max(40).default("1.0.0")
});

export const heartbeatSchema = z.object({
  deviceId: uuidSchema,
  timestamp: z.string().datetime(),
  timezone: timeZoneSchema.optional(),
  batteryPercent: z.number().int().min(0).max(100).nullish().default(null),
  isCharging: z.boolean(),
  availableStorageBytes: z.number().int().nonnegative().nullish().default(null),
  totalStorageBytes: z.number().int().nonnegative().nullish().default(null),
  appVersion: z.string().min(1).max(40),
  currentMediaId: uuidSchema.nullish().default(null),
  playbackState: z.enum(["IDLE", "PLAYING", "PAUSED", "CALLING", "ERROR"]),
  currentVolume: z.number().min(0).max(1),
  screenBrightness: z.number().min(0).max(1).optional(),
  volumeScheduleEnabled: z.boolean().optional(),
  volumeScheduleStartMinutes: z.number().int().min(0).max(1439).optional(),
  volumeScheduleEndMinutes: z.number().int().min(0).max(1439).optional(),
  volumeScheduleLevel: z.number().min(0).max(1).optional(),
  volumeScheduleActive: z.boolean().optional(),
  cameraAvailable: z.boolean(),
  microphoneAvailable: z.boolean(),
  lastSuccessfulSync: z.string().datetime().nullish().default(null),
  pendingDownloadCount: z.number().int().nonnegative(),
  failedDownloadCount: z.number().int().nonnegative(),
  presenceState: z.enum(["UNKNOWN", "IN_BED", "AWAY"]).optional(),
  nightModeActive: z.boolean().optional(),
  nightModeOverride: z.boolean().optional(),
  nightModeStartMinutes: z.number().int().min(0).max(1439).optional(),
  nightModeEndMinutes: z.number().int().min(0).max(1439).optional()
});

export const presenceSchema = z.object({
  presenceState: z.enum(["IN_BED", "AWAY"])
});

export const presignUploadSchema = z.object({
  title: z.string().trim().min(1).max(180),
  mediaType: mediaTypeSchema,
  fileName: z.string().trim().min(1).max(240),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z.number().int().positive(),
  mediaAssetId: uuidSchema.optional()
});

export const completeUploadSchema = z.object({
  uploadId: uuidSchema,
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().max(2000).optional(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i),
  durationSeconds: z.number().positive().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional()
});

export const mediaUpdateSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().max(2000).nullable().optional()
});

const scheduleBaseSchema = z.object({
    title: z.string().trim().min(1).max(180),
    deviceId: uuidSchema,
    mediaAssetId: uuidSchema.optional(),
    playlistId: uuidSchema.optional(),
    scheduleType: scheduleTypeSchema,
    localTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    timezone: timeZoneSchema.optional(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
    startDate: z.string().date().optional(),
    endDate: z.string().date().optional(),
    oneTimeAt: z.string().datetime().optional(),
    enabled: z.boolean().default(true),
    volume: z.number().min(0).max(1).default(0.8),
    repeatCount: z.number().int().min(1).max(20).default(1),
    latePlaybackMinutes: z.number().int().min(0).max(240).default(30),
    priority: z.number().int().min(0).max(100).default(50)
  });

export const createScheduleSchema = scheduleBaseSchema
  .refine((value) => Boolean(value.mediaAssetId) !== Boolean(value.playlistId), {
    message: "Schedule must reference either mediaAssetId or playlistId",
    path: ["mediaAssetId"]
  })
  .refine((value) => value.scheduleType !== "ONE_TIME" || Boolean(value.oneTimeAt), {
    message: "ONE_TIME schedules require oneTimeAt",
    path: ["oneTimeAt"]
  })
  .refine((value) => value.scheduleType === "ONE_TIME" || Boolean(value.localTime), {
    message: "Repeating schedules require localTime",
    path: ["localTime"]
  });

export const updateScheduleSchema = scheduleBaseSchema.partial().refine(
  (value) => {
    if (value.mediaAssetId && value.playlistId) return false;
    return true;
  },
  { message: "Schedule cannot reference both mediaAssetId and playlistId" }
);

export const createPlaylistSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(2000).optional(),
  shuffle: z.boolean().default(false),
  repeatMode: repeatModeSchema.default("NONE")
});

export const updatePlaylistSchema = createPlaylistSchema.partial();

export const playlistItemSchema = z.object({
  mediaAssetId: uuidSchema
});

export const playlistReorderSchema = z.object({
  orderedItemIds: z.array(uuidSchema).min(1)
});

export const importPlaylistSchema = z.object({
  title: z.string().trim().min(1).max(180),
  mediaAssetIds: z.array(uuidSchema).min(1).max(500)
}).superRefine((value, context) => {
  if (new Set(value.mediaAssetIds).size !== value.mediaAssetIds.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["mediaAssetIds"], message: "Playlist tracks must be unique" });
  }
});

export const localPlaylistImportSchema = z.object({
  playlistId: uuidSchema,
  title: z.string().trim().min(1).max(180),
  shuffle: z.boolean().default(false),
  tracks: z.array(z.object({
    mediaAssetId: uuidSchema,
    mediaVersionId: uuidSchema,
    title: z.string().trim().min(1).max(180),
    fileName: z.string().trim().min(1).max(240).refine((value) => !value.includes("/") && !value.includes("\\") && value !== "." && value !== "..", "Invalid file name"),
    sizeBytes: z.number().int().positive().max(2_000_000_000),
    sha256: z.string().regex(/^[a-f0-9]{64}$/i),
    durationSeconds: z.number().positive().max(24 * 60 * 60).optional(),
    position: z.number().int().nonnegative()
  })).min(1).max(500).superRefine((tracks, context) => {
    const positions = new Set(tracks.map((track) => track.position));
    const assets = new Set(tracks.map((track) => track.mediaAssetId));
    const versions = new Set(tracks.map((track) => track.mediaVersionId));
    if (positions.size !== tracks.length || assets.size !== tracks.length || versions.size !== tracks.length) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Track IDs and positions must be unique" });
    }
  })
});

export const createCommandSchema = z.object({
  type: commandTypeSchema,
  payload: z.record(z.string(), z.unknown()).default({}),
  expiresInSeconds: z.number().int().min(5).max(86400).default(300)
}).superRefine((value, context) => {
  if (value.type === "PLAY_PLAYLIST_NOW") {
    if (typeof value.payload.playlistId !== "string" || !uuidSchema.safeParse(value.payload.playlistId).success || (value.payload.shuffle !== undefined && typeof value.payload.shuffle !== "boolean")) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payload"],
        message: "Playlist playback requires playlistId and an optional boolean shuffle value"
      });
    }
  }
  if (value.type === "SET_VOLUME") {
    const volume = value.payload.volume;
    if (typeof volume !== "number" || !Number.isFinite(volume) || volume < 0 || volume > 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payload", "volume"],
        message: "Volume requires a number between 0 and 1"
      });
    }
  }
  if (value.type === "SET_BRIGHTNESS") {
    const brightness = value.payload.brightness;
    if (typeof brightness !== "number" || !Number.isFinite(brightness) || brightness < 0.05 || brightness > 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payload", "brightness"],
        message: "Brightness requires a number between 0.05 and 1"
      });
    }
  }
  if (value.type === "SET_NIGHT_MODE_OVERRIDE" && typeof value.payload.enabled !== "boolean") {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["payload", "enabled"],
      message: "Night-mode override requires a boolean enabled value"
    });
  }
  if (value.type === "SET_NIGHT_MODE_SCHEDULE") {
    const start = value.payload.startMinutes;
    const end = value.payload.endMinutes;
    if (!Number.isInteger(start) || !Number.isInteger(end) || Number(start) < 0 || Number(start) > 1439 || Number(end) < 0 || Number(end) > 1439 || start === end) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payload"],
        message: "Night-mode schedule requires different startMinutes and endMinutes values between 0 and 1439"
      });
    }
  }
  if (value.type === "SET_VOLUME_SCHEDULE") {
    const enabled = value.payload.enabled;
    const start = value.payload.startMinutes;
    const end = value.payload.endMinutes;
    const volume = value.payload.volume;
    if (typeof enabled !== "boolean" || !Number.isInteger(start) || !Number.isInteger(end) || Number(start) < 0 || Number(start) > 1439 || Number(end) < 0 || Number(end) > 1439 || start === end || typeof volume !== "number" || !Number.isFinite(volume) || volume < 0 || volume > 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payload"],
        message: "Volume schedule requires enabled, different daily start/end minutes, and volume between 0 and 1"
      });
    }
  }
  if (value.type === "SET_PRESENCE" && value.payload.presenceState !== "IN_BED" && value.payload.presenceState !== "AWAY") {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["payload", "presenceState"],
      message: "Presence requires IN_BED or AWAY"
    });
  }
});

export const commandFailureSchema = z.object({
  failureReason: z.string().trim().min(1).max(1000)
});

export const mediaStatusSchema = z.object({
  mediaVersionId: uuidSchema,
  status: z.enum(["PENDING", "DOWNLOADING", "VERIFYING", "READY", "FAILED"]),
  downloadProgress: z.number().min(0).max(1).default(0),
  localReady: z.boolean().default(false),
  failureReason: z.string().trim().max(1000).nullable().optional()
});
