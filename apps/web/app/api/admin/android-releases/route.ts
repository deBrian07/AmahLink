import { z } from "zod";
import { requireUser, requireUserForMutation } from "@/lib/auth";
import { env } from "@/lib/env";
import { handleRouteError, ok } from "@/lib/json";

const releaseSchema = z.object({
  version: z.string().min(1),
  versionCode: z.number().int().positive(),
  storageKey: z.string().min(1)
});

export async function GET() {
  try {
    await requireUser();
    return ok({
      releases: [
        {
          version: env("ANDROID_LATEST_VERSION", "1.0.0"),
          versionCode: Number(env("ANDROID_LATEST_VERSION_CODE", "1")),
          storageKey: env("ANDROID_APK_STORAGE_KEY", "")
        }
      ]
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireUserForMutation();
    const body = releaseSchema.parse(await request.json());
    return ok({
      accepted: true,
      release: body,
      note: "Set ANDROID_LATEST_VERSION, ANDROID_LATEST_VERSION_CODE, and ANDROID_APK_STORAGE_KEY in Railway to publish this release."
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
