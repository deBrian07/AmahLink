import { requireUser } from "@/lib/auth";
import { onlineState } from "@/lib/device-status";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await context.params;
    const device = await prisma.device.findUnique({
      where: { id },
      include: {
        currentMedia: { select: { id: true, title: true, type: true } },
        mediaStates: { include: { mediaVersion: { include: { mediaAsset: true } } } }
      }
    });
    return ok({ device, onlineState: onlineState(device?.lastSeenAt) });
  } catch (error) {
    return handleRouteError(error);
  }
}
