import { presignUploadSchema } from "@amahlink/validation";
import { audit } from "@/lib/audit";
import { requireUserForMutation } from "@/lib/auth";
import { randomToken } from "@/lib/crypto";
import { created, fail, handleRouteError } from "@/lib/json";
import { validateUploadFile, storageKeyForUpload } from "@/lib/media-policy";
import { prisma } from "@/lib/prisma";
import { presignPutObject } from "@/lib/storage";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserForMutation();
    const { id } = await context.params;
    const asset = await prisma.mediaAsset.findFirst({ where: { id, deletedAt: null } });
    if (!asset) return fail("Media asset not found", 404);
    const parsed = presignUploadSchema.parse({ ...(await request.json()), mediaAssetId: id, mediaType: asset.type });
    validateUploadFile(parsed);
    const upload = await prisma.uploadSession.create({
      data: {
        userId: user.id,
        mediaAssetId: id,
        mediaType: asset.type,
        title: parsed.title,
        fileName: parsed.fileName,
        mimeType: parsed.mimeType,
        sizeBytes: parsed.sizeBytes,
        storageKey: `pending/${randomToken(12)}`,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000)
      }
    });
    const storageKey = storageKeyForUpload({
      mediaType: asset.type,
      mediaAssetId: id,
      uploadId: upload.id,
      fileName: parsed.fileName
    });
    await prisma.uploadSession.update({ where: { id: upload.id }, data: { storageKey } });
    const uploadUrl = await presignPutObject({ key: storageKey, mimeType: parsed.mimeType, sizeBytes: parsed.sizeBytes });
    await audit({ action: "PRESIGN_REPLACE_MEDIA", userId: user.id, mediaAssetId: id, metadata: { uploadId: upload.id } });
    return created({ uploadId: upload.id, uploadUrl, storageKey, expiresAt: upload.expiresAt, headers: { "Content-Type": parsed.mimeType } });
  } catch (error) {
    return handleRouteError(error);
  }
}
