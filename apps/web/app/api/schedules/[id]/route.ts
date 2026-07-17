import { updateScheduleSchema } from "@amahlink/validation";
import { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { requireUser, requireUserForMutation } from "@/lib/auth";
import { bumpManifest } from "@/lib/manifest";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { schedulesConflict } from "@/lib/schedule-conflicts";

function normalize(body: ReturnType<typeof updateScheduleSchema.parse>): Prisma.ScheduleUpdateInput {
  const data: Prisma.ScheduleUpdateInput = {};
  if (body.title !== undefined) data.title = body.title;
  if (body.deviceId !== undefined) data.device = { connect: { id: body.deviceId } };
  if (body.mediaAssetId !== undefined) data.mediaAsset = { connect: { id: body.mediaAssetId } };
  if (body.playlistId !== undefined) data.playlist = { connect: { id: body.playlistId } };
  if (body.scheduleType !== undefined) data.scheduleType = body.scheduleType;
  if (body.localTime !== undefined) data.localTime = body.localTime;
  if (body.timezone !== undefined) data.timezone = body.timezone;
  if (body.daysOfWeek !== undefined) data.daysOfWeek = body.daysOfWeek;
  if (body.startDate !== undefined) data.startDate = new Date(body.startDate);
  if (body.endDate !== undefined) data.endDate = new Date(body.endDate);
  if (body.oneTimeAt !== undefined) data.oneTimeAt = new Date(body.oneTimeAt);
  if (body.enabled !== undefined) data.enabled = body.enabled;
  if (body.volume !== undefined) data.volume = body.volume;
  if (body.repeatCount !== undefined) data.repeatCount = body.repeatCount;
  if (body.latePlaybackMinutes !== undefined) data.latePlaybackMinutes = body.latePlaybackMinutes;
  if (body.priority !== undefined) data.priority = body.priority;
  return data;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await context.params;
    const schedule = await prisma.schedule.findUnique({
      where: { id },
      include: { device: true, mediaAsset: true, playlist: true }
    });
    return ok({ schedule });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserForMutation();
    const { id } = await context.params;
    const body = updateScheduleSchema.parse(await request.json());
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.schedule.findUniqueOrThrow({ where: { id } });
      const candidate = {
        ...existing,
        deviceId: body.deviceId ?? existing.deviceId,
        scheduleType: body.scheduleType ?? existing.scheduleType,
        localTime: body.localTime ?? existing.localTime,
        timezone: body.timezone ?? existing.timezone,
        daysOfWeek: body.daysOfWeek ?? existing.daysOfWeek,
        startDate: body.startDate ? new Date(body.startDate) : existing.startDate,
        endDate: body.endDate ? new Date(body.endDate) : existing.endDate,
        oneTimeAt: body.oneTimeAt ? new Date(body.oneTimeAt) : existing.oneTimeAt,
        enabled: body.enabled ?? existing.enabled
      };
      if (candidate.enabled) {
        const others = await tx.schedule.findMany({
          where: { deviceId: candidate.deviceId, enabled: true, id: { not: id } }
        });
        if (others.some((item) => schedulesConflict(candidate, item))) return null;
      }
      const schedule = await tx.schedule.update({ where: { id }, data: normalize(body) });
      return { schedule, previousDeviceId: existing.deviceId };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!result) return fail("That time already has a schedule. Delete it before adding another.", 409);
    await bumpManifest([result.schedule.deviceId, result.previousDeviceId]);
    await audit({ action: "UPDATE_SCHEDULE", userId: user.id, deviceId: result.schedule.deviceId, metadata: { scheduleId: id } });
    return ok({ schedule: result.schedule });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserForMutation();
    const { id } = await context.params;
    const existing = await prisma.schedule.findUniqueOrThrow({ where: { id } });
    await prisma.schedule.delete({ where: { id } });
    await bumpManifest([existing.deviceId]);
    await audit({ action: "DELETE_SCHEDULE", userId: user.id, deviceId: existing.deviceId, metadata: { scheduleId: id } });
    return ok({ deleted: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
