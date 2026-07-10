import { createScheduleSchema } from "@amahlink/validation";
import { audit } from "@/lib/audit";
import { requireUser, requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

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
    const schedule = await prisma.schedule.create({ data: scheduleData(body) });
    await bumpManifest([body.deviceId]);
    await audit({ action: "CREATE_SCHEDULE", userId: user.id, deviceId: body.deviceId, metadata: { scheduleId: schedule.id } });
    return ok({ schedule });
  } catch (error) {
    return handleRouteError(error);
  }
}
