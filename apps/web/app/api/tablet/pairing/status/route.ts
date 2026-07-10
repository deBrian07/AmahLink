import { hmacHash } from "@/lib/crypto";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const pairingId = url.searchParams.get("pairingId");
    const pairingCode = url.searchParams.get("pairingCode");
    if (!pairingId || !pairingCode) return fail("pairingId and pairingCode are required", 422);
    const pairing = await prisma.pairingCode.findUnique({ where: { id: pairingId } });
    if (!pairing || pairing.codeHash !== hmacHash(pairingCode, "PAIRING_SECRET")) return fail("Pairing session not found", 404);
    if (pairing.expiresAt < new Date() && !pairing.claimedDeviceId) {
      return ok({ paired: false, expired: true });
    }
    if (!pairing.claimedDeviceId) return ok({ paired: false, expired: false });
    const device = await prisma.device.findUnique({ where: { id: pairing.claimedDeviceId } });
    return ok({ paired: true, expired: false, deviceId: pairing.claimedDeviceId, manifestRevision: device?.manifestRevision ?? 1 });
  } catch (error) {
    return handleRouteError(error);
  }
}
