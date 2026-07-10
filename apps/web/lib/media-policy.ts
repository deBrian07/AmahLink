import path from "node:path";
import type { MediaType } from "@prisma/client";
import { uploadLimitBytes } from "./env";

const allowed: Record<MediaType, { mime: string[]; ext: string[] }> = {
  VIDEO: {
    mime: ["video/mp4", "video/webm", "video/quicktime"],
    ext: [".mp4", ".webm", ".mov"]
  },
  AUDIO: {
    mime: ["audio/mpeg", "audio/mp4", "audio/aac", "audio/wav", "audio/webm", "audio/x-m4a"],
    ext: [".mp3", ".m4a", ".aac", ".wav", ".webm"]
  },
  MUSIC: {
    mime: ["audio/mpeg", "audio/mp4", "audio/aac", "audio/wav", "audio/webm", "audio/x-m4a"],
    ext: [".mp3", ".m4a", ".aac", ".wav", ".webm"]
  },
  IMAGE: {
    mime: ["image/jpeg", "image/png", "image/webp"],
    ext: [".jpg", ".jpeg", ".png", ".webp"]
  }
};

export function validateUploadFile(input: { mediaType: MediaType; fileName: string; mimeType: string; sizeBytes: number }) {
  const policy = allowed[input.mediaType];
  const ext = path.extname(input.fileName).toLowerCase();
  if (!policy.mime.includes(input.mimeType)) {
    throw new Error(`Unsupported MIME type for ${input.mediaType}`);
  }
  if (!policy.ext.includes(ext)) {
    throw new Error(`Unsupported extension for ${input.mediaType}`);
  }
  if (input.sizeBytes > uploadLimitBytes(input.mediaType)) {
    throw new Error(`File exceeds configured ${input.mediaType.toLowerCase()} upload limit`);
  }
}

export function storageKeyForUpload(input: { mediaType: MediaType; mediaAssetId?: string; uploadId: string; fileName: string }) {
  const ext = path.extname(input.fileName).toLowerCase();
  const safeExt = ext || ".bin";
  return `media/${input.mediaType.toLowerCase()}/${input.mediaAssetId ?? "new"}/${input.uploadId}${safeExt}`;
}
