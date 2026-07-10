import { requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string; itemId: string }> }) {
  try {
    await requireUserForMutation();
    const { id, itemId } = await context.params;
    await prisma.playlistItem.delete({ where: { id: itemId, playlistId: id } });
    await bumpManifest();
    return ok({ deleted: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
