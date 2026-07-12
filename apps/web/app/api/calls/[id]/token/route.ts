import { requireUserForMutation } from "@/lib/auth";
import { fail, handleRouteError, ok } from "@/lib/json";
import { createLiveKitToken } from "@/lib/livekit";
import { prisma } from "@/lib/prisma";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserForMutation();
    const { id } = await context.params;
    const call = await prisma.callSession.findUnique({ where: { id } });
    if (!call || call.initiatedByUserId !== user.id || call.status === "ENDED") return fail("Call not found", 404);
    const credentials = await createLiveKitToken({
      roomName: call.roomName,
      identity: `dashboard-${user.id}`,
      displayName: user.displayName
    });
    return ok({ callId: call.id, provider: "livekit", ...credentials });
  } catch (error) {
    return handleRouteError(error);
  }
}
