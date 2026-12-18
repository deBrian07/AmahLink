import type { CommandType, MediaType, ScheduleType } from "@amahlink/shared-types";

export const API_ROUTES = {
  health: "/api/health",
  login: "/api/auth/login",
  logout: "/api/auth/logout",
  session: "/api/auth/session",
  changePassword: "/api/auth/change-password",
  pairingCreate: "/api/pairing/create",
  tabletPair: "/api/tablet/pair",
  tabletHeartbeat: "/api/tablet/heartbeat",
  tabletSync: "/api/tablet/sync",
  tabletCommands: "/api/tablet/commands",
  media: "/api/media",
  uploadsPresign: "/api/uploads/presign",
  uploadsComplete: "/api/uploads/complete",
  playlists: "/api/playlists",
  schedules: "/api/schedules",
  calls: "/api/calls"
} as const;

export interface PresignUploadRequest {
  title: string;
  mediaType: MediaType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  mediaAssetId?: string;
}

export interface CompleteUploadRequest {
  uploadId: string;
  title?: string;
  description?: string;
  sha256: string;
  durationSeconds?: number;
  width?: number;
  height?: number;
}

export interface CreateCommandRequest {
  type: CommandType;
  payload?: Record<string, unknown>;
  expiresInSeconds?: number;
}

export interface CreateScheduleRequest {
  title: string;
  deviceId: string;
  mediaAssetId?: string;
  playlistId?: string;
  scheduleType: ScheduleType;
  localTime?: string;
  timezone?: string;
  daysOfWeek?: number[];
  startDate?: string;
  endDate?: string;
  oneTimeAt?: string;
  enabled?: boolean;
  volume?: number;
  repeatCount?: number;
  latePlaybackMinutes?: number;
  priority?: number;
}
