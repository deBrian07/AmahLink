import { env } from "@/lib/env";
import { ok } from "@/lib/json";
import { presignGetObject } from "@/lib/storage";

export async function GET() {
  const storageKey = env("ANDROID_APK_STORAGE_KEY", "");
  let downloadUrl: string | null = null;
  if (storageKey) {
    try {
      downloadUrl = await presignGetObject(storageKey);
    } catch {
      downloadUrl = null;
    }
  }
  return ok({
    version: env("ANDROID_LATEST_VERSION", "1.0.0"),
    versionCode: Number(env("ANDROID_LATEST_VERSION_CODE", "1")),
    storageKey,
    downloadUrl
  });
}
