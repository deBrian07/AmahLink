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
