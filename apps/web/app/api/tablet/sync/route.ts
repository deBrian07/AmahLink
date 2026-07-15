import { requireDevice } from "@/lib/device-auth";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { presignGetObject } from "@/lib/storage";

export async function GET(request: Request) {
  try {
    const device = await requireDevice();
    const currentRevision = Number(new URL(request.url).searchParams.get("revision") ?? "0");
    if (currentRevision === device.manifestRevision) {
      return ok({ upToDate: true, revision: device.manifestRevision });
    }

    const assets = await prisma.mediaAsset.findMany({
      where: { deletedAt: null, activeVersionId: { not: null } },
      include: { activeVersion: true }
    });
    const downloads = [];
    for (const asset of assets) {
      if (!asset.activeVersion) continue;
      const state = await prisma.deviceMediaState.findUnique({
        where: { deviceId_mediaVersionId: { deviceId: device.id, mediaVersionId: asset.activeVersion.id } }
      });
      if (state?.status === "READY" && state.localReady) continue;
      if (asset.activeVersion.deliveryMethod === "LOCAL_USB") continue;
      downloads.push({
        mediaVersionId: asset.activeVersion.id,
        mediaAssetId: asset.id,
        title: asset.title,
        type: asset.type,
        downloadUrl: await presignGetObject(asset.activeVersion.storageKey),
        sha256: asset.activeVersion.sha256,
        sizeBytes: asset.activeVersion.sizeBytes,
        mimeType: asset.activeVersion.mimeType,
        versionNumber: asset.activeVersion.versionNumber
      });
    }

    const schedules = await prisma.schedule.findMany({
      where: { deviceId: device.id },
      orderBy: [{ enabled: "desc" }, { localTime: "asc" }]
    });
    const playlists = await prisma.playlist.findMany({
      include: { items: { orderBy: { position: "asc" } } },
      orderBy: { createdAt: "asc" }
    });
    return ok({
      upToDate: false,
      revision: device.manifestRevision,
      downloads,
      deletedMediaVersionIds: [],
      schedules,
      playlists
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
