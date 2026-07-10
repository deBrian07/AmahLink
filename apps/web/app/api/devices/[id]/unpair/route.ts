import { audit } from "@/lib/audit";
import { requireUserForMutation } from "@/lib/auth";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserForMutation();
    const { id } = await context.params;
    await prisma.device.update({
      where: { id },
      data: { tokenHash: null, pairedAt: null, playbackState: "IDLE" }
    });
    await audit({ action: "UNPAIR_TABLET", userId: user.id, deviceId: id });
    return ok({ unpaired: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
