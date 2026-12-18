export const APP_NAME = "AmahLink";
export const DEFAULT_TIMEZONE = "UTC";

export type UserRole = "ADMIN" | "FAMILY";
export type DeviceType = "BEDSIDE_TABLET" | "WHEELCHAIR_TABLET" | "OTHER";
export type MediaType = "VIDEO" | "AUDIO" | "MUSIC" | "IMAGE";
export type DownloadStatus = "PENDING" | "DOWNLOADING" | "VERIFYING" | "READY" | "FAILED";
export type PlaybackState = "IDLE" | "PLAYING" | "PAUSED" | "CALLING" | "ERROR";
export type CommandType =
  | "PLAY_MEDIA_NOW"
  | "PLAY_PLAYLIST_NOW"
  | "PAUSE"
  | "RESUME"
  | "STOP"
  | "SET_VOLUME"
  | "SET_BRIGHTNESS"
  | "SYNC_NOW"
  | "REFRESH_STATUS"
  | "START_CALL"
  | "END_CALL"
  | "SET_NIGHT_MODE_OVERRIDE"
  | "SET_NIGHT_MODE_SCHEDULE"
  | "SET_VOLUME_SCHEDULE"
  | "SET_PRESENCE";
export type CommandStatus = "PENDING" | "ACKNOWLEDGED" | "RUNNING" | "COMPLETED" | "FAILED" | "EXPIRED";
export type CallStatus = "CREATED" | "RINGING" | "CONNECTING" | "ACTIVE" | "ENDED" | "MISSED" | "FAILED";
export type ScheduleType = "ONE_TIME" | "DAILY" | "WEEKLY";
export type RepeatMode = "NONE" | "ONE" | "ALL";

export interface DeviceStatusSnapshot {
  deviceId: string;
  timestamp: string;
  timezone?: string;
  batteryPercent: number | null;
  isCharging: boolean;
  availableStorageBytes: number | null;
  totalStorageBytes: number | null;
  appVersion: string;
  currentMediaId: string | null;
  playbackState: PlaybackState;
  currentVolume: number;
  screenBrightness: number;
  volumeScheduleEnabled: boolean;
  volumeScheduleStartMinutes: number;
  volumeScheduleEndMinutes: number;
  volumeScheduleLevel: number;
  volumeScheduleActive: boolean;
  cameraAvailable: boolean;
  microphoneAvailable: boolean;
  lastSuccessfulSync: string | null;
  pendingDownloadCount: number;
  failedDownloadCount: number;
}

export interface SyncDownload {
  mediaVersionId: string;
  mediaAssetId: string;
  title: string;
  type: MediaType;
  downloadUrl: string;
  sha256: string;
  sizeBytes: number;
  mimeType: string;
  versionNumber: number;
}

export interface TabletSchedule {
  id: string;
  title: string;
  mediaAssetId: string | null;
  playlistId: string | null;
  scheduleType: ScheduleType;
  localTime: string | null;
  timezone: string;
  daysOfWeek: number[];
  startDate: string | null;
  endDate: string | null;
  oneTimeAt: string | null;
  enabled: boolean;
  volume: number;
  repeatCount: number;
  latePlaybackMinutes: number;
  priority: number;
}

export interface TabletPlaylist {
  id: string;
  title: string;
  shuffle: boolean;
  repeatMode: RepeatMode;
  items: Array<{
    id: string;
    mediaAssetId: string;
    position: number;
  }>;
}

export interface TabletSyncResponse {
  upToDate: boolean;
  revision: number;
  downloads?: SyncDownload[];
  deletedMediaVersionIds?: string[];
  schedules?: TabletSchedule[];
  playlists?: TabletPlaylist[];
}
