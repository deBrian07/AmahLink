import { requireUser } from "@/lib/auth";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requireUser();
    const devices = await prisma.device.findMany({
      where: { pairedAt: { not: null } },
      orderBy: { createdAt: "asc" },
      include: {
        currentMedia: { select: { id: true, title: true, type: true } },
        mediaStates: { select: { status: true } }
      }
    });
    return ok({ devices });
  } catch (error) {
    return handleRouteError(error);
  }
}
