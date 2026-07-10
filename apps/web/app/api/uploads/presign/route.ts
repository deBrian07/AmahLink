import { presignUploadSchema } from "@amahlink/validation";
import { audit } from "@/lib/audit";
import { requireUserForMutation } from "@/lib/auth";
import { randomToken } from "@/lib/crypto";
import { created, fail, handleRouteError } from "@/lib/json";
import { validateUploadFile, storageKeyForUpload } from "@/lib/media-policy";
import { prisma } from "@/lib/prisma";
import { presignPutObject } from "@/lib/storage";

export async function POST(request: Request) {
  try {
    const user = await requireUserForMutation();
    const body = presignUploadSchema.parse(await request.json());
    validateUploadFile(body);
    if (body.mediaAssetId) {
      const asset = await prisma.mediaAsset.findFirst({ where: { id: body.mediaAssetId, deletedAt: null } });
      if (!asset) return fail("Media asset not found", 404);
      if (asset.type !== body.mediaType) return fail("Replacement must use the same media type", 422);
    }
    const upload = await prisma.uploadSession.create({
      data: {
        userId: user.id,
        mediaAssetId: body.mediaAssetId,
        title: body.title,
        mediaType: body.mediaType,
        fileName: body.fileName,
        mimeType: body.mimeType,
        sizeBytes: body.sizeBytes,
        storageKey: `pending/${randomToken(12)}`,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000)
      }
    });
    const storageKey = storageKeyForUpload({
      mediaType: body.mediaType,
      mediaAssetId: body.mediaAssetId,
      uploadId: upload.id,
      fileName: body.fileName
    });
    await prisma.uploadSession.update({ where: { id: upload.id }, data: { storageKey } });
    const uploadUrl = await presignPutObject({ key: storageKey, mimeType: body.mimeType, sizeBytes: body.sizeBytes });
    await audit({ action: "PRESIGN_UPLOAD", userId: user.id, mediaAssetId: body.mediaAssetId, metadata: { uploadId: upload.id, mediaType: body.mediaType } });
    return created({
      uploadId: upload.id,
      uploadUrl,
      storageKey,
      expiresAt: upload.expiresAt,
      headers: { "Content-Type": body.mimeType }
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
