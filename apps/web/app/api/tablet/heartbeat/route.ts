import { heartbeatSchema } from "@amahlink/validation";
import { requireDevice } from "@/lib/device-auth";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const device = await requireDevice();
    const body = heartbeatSchema.parse(await request.json());
    if (body.deviceId !== device.id) return fail("Device ID does not match bearer token", 403);
    const updated = await prisma.device.update({
      where: { id: device.id },
      data: {
        lastSeenAt: new Date(body.timestamp),
        timezone: body.timezone,
        batteryPercent: body.batteryPercent,
        isCharging: body.isCharging,
        availableStorageBytes: body.availableStorageBytes,
        totalStorageBytes: body.totalStorageBytes,
        appVersion: body.appVersion,
        currentMediaId: body.currentMediaId,
        playbackState: body.playbackState,
        currentVolume: body.currentVolume,
        ...(body.screenBrightness !== undefined ? { screenBrightness: body.screenBrightness } : {}),
        cameraAvailable: body.cameraAvailable,
        microphoneAvailable: body.microphoneAvailable,
        lastSuccessfulSyncAt: body.lastSuccessfulSync ? new Date(body.lastSuccessfulSync) : null,
        pendingDownloadCount: body.pendingDownloadCount,
        failedDownloadCount: body.failedDownloadCount,
        ...(body.nightModeActive !== undefined ? { nightModeActive: body.nightModeActive } : {}),
        ...(body.nightModeOverride !== undefined ? { nightModeOverride: body.nightModeOverride } : {}),
        ...(body.nightModeStartMinutes !== undefined ? { nightModeStartMinutes: body.nightModeStartMinutes } : {}),
        ...(body.nightModeEndMinutes !== undefined ? { nightModeEndMinutes: body.nightModeEndMinutes } : {}),
        ...(body.volumeScheduleEnabled !== undefined ? { volumeScheduleEnabled: body.volumeScheduleEnabled } : {}),
        ...(body.volumeScheduleStartMinutes !== undefined ? { volumeScheduleStartMinutes: body.volumeScheduleStartMinutes } : {}),
        ...(body.volumeScheduleEndMinutes !== undefined ? { volumeScheduleEndMinutes: body.volumeScheduleEndMinutes } : {}),
        ...(body.volumeScheduleLevel !== undefined ? { volumeScheduleLevel: body.volumeScheduleLevel } : {}),
        ...(body.volumeScheduleActive !== undefined ? { volumeScheduleActive: body.volumeScheduleActive } : {}),
        ...(body.presenceState
          ? {
              presenceState: body.presenceState,
              presenceUpdatedAt: body.presenceState === device.presenceState ? device.presenceUpdatedAt : new Date(body.timestamp)
            }
          : {})
      }
    });
    return ok({ deviceId: updated.id, manifestRevision: updated.manifestRevision });
  } catch (error) {
    return handleRouteError(error);
  }
}
