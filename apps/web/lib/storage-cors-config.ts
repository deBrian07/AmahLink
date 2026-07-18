export function storageCorsOrigins(appUrl: string, extraOrigins = "") {
  const candidates = [appUrl, ...extraOrigins.split(","), "http://localhost:3000", "http://127.0.0.1:3000"];
  return [...new Set(candidates.map(normalizeOrigin).filter((origin): origin is string => Boolean(origin)))];
}

function normalizeOrigin(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    return url.origin;
  } catch {
    return null;
  }
}
