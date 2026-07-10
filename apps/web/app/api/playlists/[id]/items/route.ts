import { playlistItemSchema } from "@amahlink/validation";
import { requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUserForMutation();
    const { id } = await context.params;
    const body = playlistItemSchema.parse(await request.json());
    const last = await prisma.playlistItem.findFirst({ where: { playlistId: id }, orderBy: { position: "desc" } });
    const item = await prisma.playlistItem.create({
      data: { playlistId: id, mediaAssetId: body.mediaAssetId, position: (last?.position ?? -1) + 1 }
    });
    await bumpManifest();
    return ok({ item });
  } catch (error) {
    return handleRouteError(error);
  }
}
