import { localPlaylistImportSchema } from "@amahlink/validation";
import { requireDevice } from "@/lib/device-auth";
import { audit } from "@/lib/audit";
import { bumpManifest } from "@/lib/manifest";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const device = await requireDevice();
    const body = localPlaylistImportSchema.parse(await request.json());
    const tracks = [...body.tracks].sort((a, b) => a.position - b.position);

    await prisma.$transaction(async (tx) => {
      for (const track of tracks) {
        await tx.mediaAsset.upsert({
          where: { id: track.mediaAssetId },
          update: { title: track.title, type: "MUSIC", deletedAt: null },
          create: { id: track.mediaAssetId, title: track.title, type: "MUSIC" }
        });
        await tx.mediaVersion.upsert({
          where: { id: track.mediaVersionId },
          update: {
            mediaAssetId: track.mediaAssetId,
            mimeType: "audio/mpeg",
            sizeBytes: BigInt(track.sizeBytes),
            sha256: track.sha256.toLowerCase(),
            durationSeconds: track.durationSeconds,
            deliveryMethod: "LOCAL_USB",
            localRelativePath: `${body.playlistId}/${track.fileName}`
          },
          create: {
            id: track.mediaVersionId,
            mediaAssetId: track.mediaAssetId,
            versionNumber: 1,
            storageKey: `local:${device.id}:${track.mediaVersionId}`,
            mimeType: "audio/mpeg",
            sizeBytes: BigInt(track.sizeBytes),
            sha256: track.sha256.toLowerCase(),
            durationSeconds: track.durationSeconds,
            deliveryMethod: "LOCAL_USB",
            localRelativePath: `${body.playlistId}/${track.fileName}`
          }
        });
        await tx.mediaAsset.update({
          where: { id: track.mediaAssetId },
          data: { activeVersionId: track.mediaVersionId }
        });
        await tx.deviceMediaState.upsert({
          where: { deviceId_mediaVersionId: { deviceId: device.id, mediaVersionId: track.mediaVersionId } },
          update: { status: "READY", downloadProgress: 1, localReady: true, downloadedAt: new Date(), verifiedAt: new Date(), failureReason: null },
          create: { deviceId: device.id, mediaVersionId: track.mediaVersionId, status: "READY", downloadProgress: 1, localReady: true, downloadedAt: new Date(), verifiedAt: new Date() }
        });
      }

      await tx.playlist.upsert({
        where: { id: body.playlistId },
        update: { title: body.title, shuffle: body.shuffle, repeatMode: "ALL" },
        create: { id: body.playlistId, title: body.title, shuffle: body.shuffle, repeatMode: "ALL", description: "Stored locally on Grandma's tablet" }
      });
      await tx.playlistItem.deleteMany({ where: { playlistId: body.playlistId } });
      await tx.playlistItem.createMany({
        data: tracks.map((track) => ({ playlistId: body.playlistId, mediaAssetId: track.mediaAssetId, position: track.position }))
      });
    }, { maxWait: 10_000, timeout: 30_000 });

    await bumpManifest([device.id]);
    await audit({ action: "IMPORT_LOCAL_PLAYLIST", deviceId: device.id, metadata: { playlistId: body.playlistId, trackCount: tracks.length } });
    return ok({ playlistId: body.playlistId, importedTracks: tracks.length });
  } catch (error) {
    return handleRouteError(error);
  }
}
