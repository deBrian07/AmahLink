import { requireUser } from "@/lib/auth";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { presignGetObject } from "@/lib/storage";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await context.params;
    const asset = await prisma.mediaAsset.findFirst({
      where: { id, deletedAt: null },
      include: { activeVersion: true }
    });
    if (!asset?.activeVersion) return fail("Media preview is not available", 404);
    if (asset.activeVersion.deliveryMethod === "LOCAL_USB") return fail("This track is stored only on Grandma's tablet", 409);
    const previewUrl = await presignGetObject(asset.activeVersion.storageKey);
    return ok({ previewUrl, expiresInSeconds: 900 });
  } catch (error) {
    return handleRouteError(error);
  }
}
