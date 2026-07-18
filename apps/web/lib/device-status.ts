type DateLike = Date | string | null | undefined;

function asDate(value: DateLike) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function onlineState(lastSeenAt: DateLike, now = Date.now()) {
  if (!lastSeenAt) return { label: "Offline", tone: "offline" as const };
  const date = asDate(lastSeenAt);
  if (!date) return { label: "Offline", tone: "offline" as const };
  const ageMs = now - date.getTime();
  if (ageMs <= 2 * 60 * 1000) return { label: "Online", tone: "online" as const };
  if (ageMs <= 10 * 60 * 1000) return { label: "Possibly disconnected", tone: "warning" as const };
  return { label: "Offline", tone: "offline" as const };
}

export function formatBytes(value: bigint | number | null | undefined) {
  if (value === null || value === undefined) return "Unknown";
  const n = typeof value === "bigint" ? Number(value) : value;
  const units = ["B", "KB", "MB", "GB", "TB"];
  let size = n;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

export function relativeTime(value: DateLike, now = Date.now()) {
  const date = asDate(value);
  if (!date) return "Never";
  const seconds = Math.max(0, Math.round((now - date.getTime()) / 1000));
  if (seconds < 60) return `${seconds} seconds ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hours ago`;
  const days = Math.round(hours / 24);
  return `${days} days ago`;
}
