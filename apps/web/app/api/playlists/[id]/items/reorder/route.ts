import { playlistReorderSchema } from "@amahlink/validation";
import { requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUserForMutation();
    const { id } = await context.params;
    const body = playlistReorderSchema.parse(await request.json());
    await prisma.$transaction(
      body.orderedItemIds.map((itemId, index) =>
        prisma.playlistItem.update({ where: { id: itemId, playlistId: id }, data: { position: index } })
      )
    );
    await bumpManifest();
    return ok({ reordered: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
