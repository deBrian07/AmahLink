import { requireUser } from "@/lib/auth";
import { webRtcIceServers } from "@/lib/env";
import { handleRouteError, ok } from "@/lib/json";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await context.params;
    return ok({
      callId: id,
      provider: "railway-webrtc-signaling",
      rtcConfig: { iceServers: webRtcIceServers() }
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
