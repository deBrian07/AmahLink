import { hmacHash } from "@/lib/crypto";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { claimedPairingStatus, pairingExpiry } from "@/lib/tablet-pairing";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const pairingId = url.searchParams.get("pairingId");
    const pairingCode = url.searchParams.get("pairingCode");
    if (!pairingId || !pairingCode) return fail("pairingId and pairingCode are required", 422);
    const pairing = await prisma.pairingCode.findUnique({ where: { id: pairingId } });
    if (!pairing || pairing.codeHash !== hmacHash(pairingCode, "PAIRING_SECRET")) return fail("Pairing session not found", 404);
    const init = { headers: { "Cache-Control": "no-store" } };
    if (pairing.claimedDeviceId) return ok(await claimedPairingStatus(pairing.claimedDeviceId), init);
    const expiry = pairingExpiry(pairing.expiresAt);
    return ok({ paired: false, expired: expiry.expiresInMs === 0, ...expiry }, init);
  } catch (error) {
    return handleRouteError(error);
  }
}
