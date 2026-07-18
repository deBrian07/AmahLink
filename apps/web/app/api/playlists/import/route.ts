import { importPlaylistSchema } from "@amahlink/validation";
import { requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const user = await requireUserForMutation();
    const body = importPlaylistSchema.parse(await request.json());
    const assets = await prisma.mediaAsset.findMany({
      where: {
        id: { in: body.mediaAssetIds },
        type: "MUSIC",
        deletedAt: null,
        createdByUserId: user.id,
        activeVersionId: { not: null }
      },
      select: { id: true }
    });
    if (assets.length !== body.mediaAssetIds.length) return fail("One or more uploaded tracks are unavailable", 422);

    const playlist = await prisma.$transaction(async (tx) => {
      const created = await tx.playlist.create({
        data: { title: body.title, shuffle: false, repeatMode: "NONE" }
      });
      await tx.playlistItem.createMany({
        data: body.mediaAssetIds.map((mediaAssetId, position) => ({
          playlistId: created.id,
          mediaAssetId,
          position
        }))
      });
      return created;
    });
    await bumpManifest();
    return ok({ playlist });
  } catch (error) {
    return handleRouteError(error);
  }
}
