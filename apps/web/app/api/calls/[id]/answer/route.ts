import { requireDevice } from "@/lib/device-auth";
import { webRtcIceServers } from "@/lib/env";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const device = await requireDevice();
    const { id } = await context.params;
    const call = await prisma.callSession.findFirst({ where: { id, deviceId: device.id } });
    if (!call) return fail("Call not found", 404);
    const updated = await prisma.callSession.update({
      where: { id },
      data: { status: "ACTIVE", answeredAt: call.answeredAt ?? new Date() }
    });
    await prisma.device.update({ where: { id: device.id }, data: { playbackState: "CALLING" } });
    return ok({ call: updated, rtcConfig: { iceServers: webRtcIceServers() } });
  } catch (error) {
    return handleRouteError(error);
  }
}
