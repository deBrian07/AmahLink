import { audit } from "@/lib/audit";
import { requireUser, requireUserForMutation } from "@/lib/auth";
import { webRtcIceServers } from "@/lib/env";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requireUser();
    const calls = await prisma.callSession.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { device: true }
    });
    return ok({ calls, rtcConfig: { iceServers: webRtcIceServers() } });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUserForMutation();
    const body = (await request.json().catch(() => ({}))) as { deviceId?: string };
    const device =
      body.deviceId
        ? await prisma.device.findUnique({ where: { id: body.deviceId } })
        : await prisma.device.findFirst({ where: { pairedAt: { not: null } }, orderBy: { createdAt: "asc" } });
    if (!device) return fail("No paired tablet is available", 404);
    const call = await prisma.callSession.create({
      data: {
        deviceId: device.id,
        initiatedByUserId: user.id,
        roomName: `amahlink-${crypto.randomUUID()}`,
        status: "RINGING"
      }
    });
    const command = await prisma.deviceCommand.create({
      data: {
        deviceId: device.id,
        type: "START_CALL",
        payloadJson: { callId: call.id, roomName: call.roomName },
        expiresAt: new Date(Date.now() + 2 * 60 * 1000)
      }
    });
    await audit({ action: "START_CALL", userId: user.id, deviceId: device.id, metadata: { callId: call.id, commandId: command.id } });
    return ok({ call, command, rtcConfig: { iceServers: webRtcIceServers() } });
  } catch (error) {
    return handleRouteError(error);
  }
}
