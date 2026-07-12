import { z } from "zod";
import { getCurrentUser, requireUserForMutation } from "@/lib/auth";
import { requireDevice } from "@/lib/device-auth";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

const endSchema = z.object({
  endReason: z.string().trim().max(200).default("ended")
});

async function actor() {
  const auth = await getCurrentUser();
  if (auth) {
    await requireUserForMutation();
    return { userId: auth.id, deviceId: null as string | null };
  }
  const device = await requireDevice();
  return { userId: null as string | null, deviceId: device.id };
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const who = await actor();
    const { id } = await context.params;
    const body = endSchema.parse(await request.json().catch(() => ({})));
    const existing = await prisma.callSession.findUnique({ where: { id } });
    if (!existing || (who.deviceId && existing.deviceId !== who.deviceId)) return fail("Call not found", 404);
    if (existing.status === "ENDED") return ok({ call: existing });
    const call = await prisma.callSession.update({
      where: { id },
      data: { status: "ENDED", endedAt: new Date(), endReason: body.endReason }
    });
    if (who.userId) {
      await prisma.deviceCommand.create({
        data: {
          deviceId: call.deviceId,
          type: "END_CALL",
          payloadJson: { callId: call.id },
          expiresAt: new Date(Date.now() + 60 * 1000)
        }
      });
    } else {
      await prisma.callSignal.create({
        data: {
          callId: call.id,
          sender: "tablet",
          recipient: "dashboard",
          signalType: "end",
          payloadJson: { reason: body.endReason }
        }
      });
    }
    await prisma.device.update({ where: { id: call.deviceId }, data: { playbackState: "IDLE" } });
    await prisma.auditLog.create({
      data: { action: "END_CALL", userId: who.userId ?? undefined, deviceId: call.deviceId, metadataJson: { callId: call.id, endedByDevice: who.deviceId } }
    });
    return ok({ call });
  } catch (error) {
    return handleRouteError(error);
  }
}
