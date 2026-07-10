import { requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUserForMutation();
    const { id } = await context.params;
    const schedule = await prisma.schedule.update({ where: { id }, data: { enabled: false } });
    await bumpManifest([schedule.deviceId]);
    return ok({ schedule });
  } catch (error) {
    return handleRouteError(error);
  }
}
