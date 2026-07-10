import { createPlaylistSchema } from "@amahlink/validation";
import { requireUser, requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requireUser();
    const playlists = await prisma.playlist.findMany({
      orderBy: { createdAt: "desc" },
      include: { items: { include: { mediaAsset: { include: { activeVersion: true } } }, orderBy: { position: "asc" } } }
    });
    return ok({ playlists });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireUserForMutation();
    const body = createPlaylistSchema.parse(await request.json());
    const playlist = await prisma.playlist.create({ data: body });
    await bumpManifest();
    return ok({ playlist });
  } catch (error) {
    return handleRouteError(error);
  }
}
