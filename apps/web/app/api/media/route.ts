import { z } from "zod";
import { mediaTypeSchema } from "@amahlink/validation";
import { requireUser, requireUserForMutation } from "@/lib/auth";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

const createMediaSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(2000).optional(),
  type: mediaTypeSchema
});

export async function GET() {
  try {
    await requireUser();
    const media = await prisma.mediaAsset.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      include: {
        activeVersion: true,
        versions: { orderBy: { versionNumber: "desc" }, take: 3 },
        schedules: { select: { id: true } },
        playlistItems: { select: { id: true } }
      }
    });
    return ok({ media });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUserForMutation();
    const body = createMediaSchema.parse(await request.json());
    const asset = await prisma.mediaAsset.create({
      data: {
        title: body.title,
        description: body.description,
        type: body.type,
        createdByUserId: user.id
      }
    });
    return ok({ mediaAsset: asset });
  } catch (error) {
    return handleRouteError(error);
  }
}
