import { z } from "zod";
import { hmacHash } from "@/lib/crypto";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { claimedPairingStatus, isPairingCodeCollision, pairingExpiry, PAIRING_CODE_ATTEMPTS, TABLET_PAIRING_TTL_MS } from "@/lib/tablet-pairing";

const refreshSchema = z.object({
  pairingId: z.uuid(),
  pairingCode: z.string().regex(/^\d{6}$/),
  deviceToken: z.string().min(1).max(128)
});

function refreshedCode(pairingId: string, deviceToken: string, expiresAt: Date) {
  // Derive rotated codes so a tablet can recover a lost response without storing plaintext codes.
  const hash = hmacHash(`tablet-refresh:${pairingId}:${expiresAt.getTime()}:${deviceToken}`, "PAIRING_SECRET");
  return String(Number.parseInt(hash.slice(0, 12), 16) % 1_000_000).padStart(6, "0");
}

export async function POST(request: Request) {
  try {
    const { pairingId, pairingCode, deviceToken } = refreshSchema.parse(await request.json());
    const tokenHash = hmacHash(deviceToken, "DEVICE_TOKEN_SECRET");
    const submittedCodeHash = hmacHash(pairingCode, "PAIRING_SECRET");
    const init = { headers: { "Cache-Control": "no-store" } };

    for (let attempt = 0; attempt < PAIRING_CODE_ATTEMPTS; attempt++) {
      const pairing = await prisma.pairingCode.findUnique({ where: { id: pairingId } });
      if (!pairing || pairing.pendingDeviceTokenHash !== tokenHash) return fail("Pairing session not found", 404);
      if (pairing.claimedDeviceId) return ok(await claimedPairingStatus(pairing.claimedDeviceId), init);

      const previousExpiry = pairingExpiry(pairing.expiresAt);
      if (pairing.codeHash !== submittedCodeHash && previousExpiry.expiresInMs > 0) {
        const currentCode = refreshedCode(pairingId, deviceToken, pairing.expiresAt);
        if (hmacHash(currentCode, "PAIRING_SECRET") !== pairing.codeHash) return fail("Pairing session not found", 404);
        return ok({ paired: false, expired: false, pairingId, pairingCode: currentCode, deviceToken, ...previousExpiry }, init);
      }

      const expiresAt = new Date(Math.max(Date.now() + TABLET_PAIRING_TTL_MS, pairing.expiresAt.getTime() + 1) + attempt);
      const nextCode = refreshedCode(pairingId, deviceToken, expiresAt);
      const codeHash = hmacHash(nextCode, "PAIRING_SECRET");
      if (codeHash === pairing.codeHash || codeHash === submittedCodeHash) continue;

      try {
        const updated = await prisma.pairingCode.updateMany({
          where: { id: pairingId, codeHash: pairing.codeHash, expiresAt: pairing.expiresAt, usedAt: null },
          data: { codeHash, expiresAt }
        });
        if (updated.count === 1) {
          return ok({ paired: false, expired: false, pairingId, pairingCode: nextCode, deviceToken, ...pairingExpiry(expiresAt) }, init);
        }
      } catch (error) {
        if (!isPairingCodeCollision(error)) throw error;
      }
    }
    return fail("Could not refresh the pairing code. Try again.", 503);
  } catch (error) {
    return handleRouteError(error);
  }
}
