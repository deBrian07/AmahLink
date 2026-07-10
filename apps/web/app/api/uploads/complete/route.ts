import { completeUploadSchema } from "@amahlink/validation";
import { audit } from "@/lib/audit";
import { requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const user = await requireUserForMutation();
    const body = completeUploadSchema.parse(await request.json());
    const upload = await prisma.uploadSession.findUnique({ where: { id: body.uploadId } });
    if (!upload || upload.userId !== user.id) return fail("Upload not found", 404);
    if (upload.status === "COMPLETED" && upload.mediaVersionId) {
      const version = await prisma.mediaVersion.findUnique({ where: { id: upload.mediaVersionId }, include: { mediaAsset: true } });
      return ok({ mediaAsset: version?.mediaAsset, mediaVersion: version });
    }
    if (upload.expiresAt < new Date()) return fail("Upload session expired", 410);

    const result = await prisma.$transaction(async (tx) => {
      let mediaAssetId = upload.mediaAssetId;
      if (!mediaAssetId) {
        const asset = await tx.mediaAsset.create({
          data: {
            title: body.title ?? upload.title,
            description: body.description,
            type: upload.mediaType,
            createdByUserId: user.id
          }
        });
        mediaAssetId = asset.id;
      } else if (body.title || body.description !== undefined) {
        await tx.mediaAsset.update({
          where: { id: mediaAssetId },
          data: {
            title: body.title,
            description: body.description
          }
        });
      }

      const latest = await tx.mediaVersion.findFirst({
        where: { mediaAssetId },
        orderBy: { versionNumber: "desc" }
      });
      const version = await tx.mediaVersion.create({
        data: {
          mediaAssetId,
          versionNumber: (latest?.versionNumber ?? 0) + 1,
          storageKey: upload.storageKey,
          mimeType: upload.mimeType,
          sizeBytes: upload.sizeBytes,
          sha256: body.sha256.toLowerCase(),
          durationSeconds: body.durationSeconds,
          width: body.width,
          height: body.height
        }
      });
      const asset = await tx.mediaAsset.update({
        where: { id: mediaAssetId },
        data: { activeVersionId: version.id },
        include: { activeVersion: true }
      });
      await tx.uploadSession.update({
        where: { id: upload.id },
        data: { status: "COMPLETED", mediaVersionId: version.id, completedAt: new Date() }
      });
      return { mediaAsset: asset, mediaVersion: version };
    });

    await bumpManifest();
    await audit({
      action: upload.mediaAssetId ? "REPLACE_MEDIA" : "UPLOAD_MEDIA",
      userId: user.id,
      mediaAssetId: result.mediaAsset.id,
      metadata: { mediaVersionId: result.mediaVersion.id }
    });
    return ok(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
