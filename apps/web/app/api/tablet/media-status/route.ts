import { mediaStatusSchema } from "@amahlink/validation";
import { requireDevice } from "@/lib/device-auth";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const device = await requireDevice();
    const body = mediaStatusSchema.parse(await request.json());
    const state = await prisma.deviceMediaState.upsert({
      where: { deviceId_mediaVersionId: { deviceId: device.id, mediaVersionId: body.mediaVersionId } },
      update: {
        status: body.status,
        downloadProgress: body.downloadProgress,
        localReady: body.localReady,
        lastAttemptAt: new Date(),
        downloadedAt: body.status === "READY" ? new Date() : undefined,
        verifiedAt: body.status === "READY" ? new Date() : undefined,
        failureReason: body.failureReason ?? null
      },
      create: {
        deviceId: device.id,
        mediaVersionId: body.mediaVersionId,
        status: body.status,
        downloadProgress: body.downloadProgress,
        localReady: body.localReady,
        lastAttemptAt: new Date(),
        downloadedAt: body.status === "READY" ? new Date() : undefined,
        verifiedAt: body.status === "READY" ? new Date() : undefined,
        failureReason: body.failureReason ?? null
      }
    });
    return ok({ state });
  } catch (error) {
    return handleRouteError(error);
  }
}
