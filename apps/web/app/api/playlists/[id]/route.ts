import { updatePlaylistSchema } from "@amahlink/validation";
import { requireUser, requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await context.params;
    const playlist = await prisma.playlist.findUnique({
      where: { id },
      include: { items: { include: { mediaAsset: { include: { activeVersion: true } } }, orderBy: { position: "asc" } } }
    });
    return ok({ playlist });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUserForMutation();
    const { id } = await context.params;
    const body = updatePlaylistSchema.parse(await request.json());
    const playlist = await prisma.playlist.update({ where: { id }, data: body });
    await bumpManifest();
    return ok({ playlist });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUserForMutation();
    const { id } = await context.params;
    await prisma.playlist.delete({ where: { id } });
    await bumpManifest();
    return ok({ deleted: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
