"use client";

export function csrfToken() {
  return document.cookie
    .split("; ")
    .find((row) => row.startsWith("amahlink_csrf="))
    ?.split("=")[1];
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const method = options.method ?? "GET";
  const headers = new Headers(options.headers);
  if (method !== "GET") {
    headers.set("content-type", headers.get("content-type") ?? "application/json");
    const csrf = csrfToken();
    if (csrf) headers.set("x-csrf-token", decodeURIComponent(csrf));
  }
  const response = await fetch(url, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.error?.message ?? `Request failed: ${response.status}`);
  }
  return payload.data as T;
}

export async function sha256Hex(file: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: { attempts?: number; delaysMs?: number[]; onRetry?: (attempt: number) => void } = {}
): Promise<T> {
  const attempts = options.attempts ?? 3;
  const delaysMs = options.delaysMs ?? [600, 1_500];
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt === attempts) break;
      options.onRetry?.(attempt + 1);
      await new Promise((resolve) => globalThis.setTimeout(resolve, delaysMs[attempt - 1] ?? delaysMs.at(-1) ?? 0));
    }
  }
  throw lastError;
}

export async function uploadToStorage(
  uploadUrl: string,
  headers: Record<string, string>,
  file: Blob,
  onRetry?: (attempt: number) => void
) {
  return withRetry(async () => {
    const response = await fetch(uploadUrl, { method: "PUT", headers, body: file });
    if (!response.ok) throw new Error(`Storage upload failed: ${response.status}`);
  }, { onRetry });
}
