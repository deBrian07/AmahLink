import { createScheduleSchema } from "@amahlink/validation";
import { DEFAULT_TIMEZONE } from "@amahlink/shared-types";
import { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { requireUser, requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { schedulesConflict } from "@/lib/schedule-conflicts";

function scheduleData(body: ReturnType<typeof createScheduleSchema.parse>) {
  return {
    ...body,
    startDate: body.startDate ? new Date(body.startDate) : undefined,
    endDate: body.endDate ? new Date(body.endDate) : undefined,
    oneTimeAt: body.oneTimeAt ? new Date(body.oneTimeAt) : undefined
  };
}

export async function GET() {
  try {
    await requireUser();
    const schedules = await prisma.schedule.findMany({
      orderBy: [{ enabled: "desc" }, { localTime: "asc" }, { oneTimeAt: "asc" }],
      include: { device: true, mediaAsset: { include: { activeVersion: true } }, playlist: true }
    });
    return ok({ schedules });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUserForMutation();
    const body = createScheduleSchema.parse(await request.json());
    const schedule = await prisma.$transaction(async (tx) => {
      const device = await tx.device.findUnique({
        where: { id: body.deviceId },
        select: { timezone: true }
      });
      if (!device) throw fail("Device not found", 404);
      const candidate = { ...scheduleData(body), timezone: body.timezone ?? device.timezone ?? DEFAULT_TIMEZONE };
      const existing = await tx.schedule.findMany({ where: { deviceId: body.deviceId, enabled: true } });
      if (existing.some((item) => schedulesConflict(candidate, item))) return null;
      return tx.schedule.create({ data: candidate });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!schedule) return fail("That time already has a schedule. Delete it before adding another.", 409);
    await bumpManifest([body.deviceId]);
    await audit({ action: "CREATE_SCHEDULE", userId: user.id, deviceId: body.deviceId, metadata: { scheduleId: schedule.id } });
    return ok({ schedule });
  } catch (error) {
    return handleRouteError(error);
  }
}
