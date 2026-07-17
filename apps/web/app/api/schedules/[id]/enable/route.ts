import { Prisma } from "@prisma/client";
import { requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { schedulesConflict } from "@/lib/schedule-conflicts";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUserForMutation();
    const { id } = await context.params;
    const schedule = await prisma.$transaction(async (tx) => {
      const candidate = await tx.schedule.findUniqueOrThrow({ where: { id } });
      const others = await tx.schedule.findMany({
        where: { deviceId: candidate.deviceId, enabled: true, id: { not: id } }
      });
      if (others.some((item) => schedulesConflict(candidate, item))) return null;
      return tx.schedule.update({ where: { id }, data: { enabled: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!schedule) return fail("That time already has a schedule. Delete it before enabling this one.", 409);
    await bumpManifest([schedule.deviceId]);
    return ok({ schedule });
  } catch (error) {
    return handleRouteError(error);
  }
}
