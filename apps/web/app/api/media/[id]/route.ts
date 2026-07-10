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
    const mediaAsset = await prisma.mediaAsset.update({
      where: { id },
      data: { deletedAt: new Date() }
    });
    await bumpManifest();
    await audit({ action: "DELETE_MEDIA", userId: user.id, mediaAssetId: id });
    return ok({ mediaAsset });
  } catch (error) {
    return handleRouteError(error);
  }
}
