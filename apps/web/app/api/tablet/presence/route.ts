import { presenceSchema } from "@amahlink/validation";
import { requireDevice } from "@/lib/device-auth";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const device = await requireDevice();
    const body = presenceSchema.parse(await request.json());
    const now = new Date();
    const updated = await prisma.device.update({
      where: { id: device.id },
      data: {
        presenceState: body.presenceState,
        presenceUpdatedAt: body.presenceState === device.presenceState ? device.presenceUpdatedAt ?? now : now,
        lastSeenAt: now
      }
    });
    console.info(JSON.stringify({
      level: "info",
      event: "presence_update",
      deviceId: updated.id,
      presenceState: updated.presenceState
    }));
    return ok({ presenceState: updated.presenceState, presenceUpdatedAt: updated.presenceUpdatedAt });
  } catch (error) {
    return handleRouteError(error);
  }
}
