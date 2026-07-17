import { mediaUpdateSchema } from "@amahlink/validation";
import { audit } from "@/lib/audit";
import { requireUser, requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await context.params;
    const mediaAsset = await prisma.mediaAsset.findFirst({
      where: { id, deletedAt: null },
      include: {
        activeVersion: true,
        versions: { orderBy: { versionNumber: "desc" } },
        schedules: true,
        playlistItems: true
      }
    });
    if (!mediaAsset) return fail("Media asset not found", 404);
    return ok({ mediaAsset });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserForMutation();
    const { id } = await context.params;
    const body = mediaUpdateSchema.parse(await request.json());
    const mediaAsset = await prisma.mediaAsset.update({
      where: { id },
      data: { title: body.title, description: body.description }
    });
    await audit({ action: "UPDATE_MEDIA", userId: user.id, mediaAssetId: id });
    return ok({ mediaAsset });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserForMutation();
    const { id } = await context.params;
    const existing = await prisma.mediaAsset.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        playlistItems: { select: { playlistId: true } },
        deviceCurrentOf: { select: { id: true } }
      }
    });
    if (!existing) return fail("Media asset not found", 404);

    const result = await prisma.$transaction(async (tx) => {
      const removedSchedules = await tx.schedule.deleteMany({ where: { mediaAssetId: id } });
      const removedPlaylistItems = await tx.playlistItem.deleteMany({ where: { mediaAssetId: id } });
      await tx.device.updateMany({
        where: { currentMediaId: id },
        data: { currentMediaId: null, playbackState: "IDLE" }
      });
      const mediaAsset = await tx.mediaAsset.update({
        where: { id },
        data: { deletedAt: new Date() }
      });

      let removedPlaylists = 0;
      for (const playlistId of new Set(existing.playlistItems.map((item) => item.playlistId))) {
        const remainingItems = await tx.playlistItem.count({ where: { playlistId } });
        if (remainingItems === 0) {
          await tx.schedule.deleteMany({ where: { playlistId } });
          await tx.playlist.delete({ where: { id: playlistId } });
          removedPlaylists += 1;
        }
      }
      return { mediaAsset, removedSchedules: removedSchedules.count, removedPlaylistItems: removedPlaylistItems.count, removedPlaylists };
    });

    await bumpManifest();
    const devices = await prisma.device.findMany({ where: { pairedAt: { not: null } }, select: { id: true } });
    if (devices.length > 0) {
      const now = new Date();
      const activeDeviceIds = new Set(existing.deviceCurrentOf.map((device) => device.id));
      await prisma.deviceCommand.createMany({
        data: devices.flatMap((device) => [
          ...(activeDeviceIds.has(device.id) ? [{
            deviceId: device.id,
            type: "STOP" as const,
            payloadJson: {},
            idempotencyKey: `${device.id}:delete-media-stop-${id}`,
            createdAt: now,
            expiresAt: new Date(now.getTime() + 5 * 60 * 1000)
          }] : []),
          {
            deviceId: device.id,
            type: "SYNC_NOW" as const,
            payloadJson: {},
            idempotencyKey: `${device.id}:delete-media-sync-${id}`,
            createdAt: new Date(now.getTime() + 1),
            expiresAt: new Date(now.getTime() + 5 * 60 * 1000)
          }
        ]),
        skipDuplicates: true
      });
    }
    await audit({
      action: "DELETE_MEDIA",
      userId: user.id,
      mediaAssetId: id,
      metadata: {
        removedSchedules: result.removedSchedules,
        removedPlaylistItems: result.removedPlaylistItems,
        removedPlaylists: result.removedPlaylists
      }
    });
    return ok(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
