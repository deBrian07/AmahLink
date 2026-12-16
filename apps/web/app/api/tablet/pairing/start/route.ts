import { z } from "zod";
import { hmacHash, randomToken, sixDigitCode } from "@/lib/crypto";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { isPairingCodeCollision, pairingExpiry, PAIRING_CODE_ATTEMPTS, TABLET_PAIRING_TTL_MS } from "@/lib/tablet-pairing";

const startSchema = z.object({
  deviceName: z.string().trim().min(1).max(120).default("Grandma's Bedside Tablet"),
  location: z.string().trim().min(1).max(120).default("Hospital bedside"),
  deviceType: z.enum(["BEDSIDE_TABLET", "WHEELCHAIR_TABLET", "OTHER"]).default("BEDSIDE_TABLET"),
  appVersion: z.string().trim().min(1).max(40).default("1.0.0")
});

export async function POST(request: Request) {
  try {
    const body = startSchema.parse(await request.json().catch(() => ({})));
    const deviceToken = randomToken(40);
    const pendingDeviceTokenHash = hmacHash(deviceToken, "DEVICE_TOKEN_SECRET");
    for (let attempt = 0; attempt < PAIRING_CODE_ATTEMPTS; attempt++) {
      const pairingCode = sixDigitCode();
      try {
        const pairing = await prisma.pairingCode.create({
          data: {
            ...body,
            codeHash: hmacHash(pairingCode, "PAIRING_SECRET"),
            pendingDeviceTokenHash,
            expiresAt: new Date(Date.now() + TABLET_PAIRING_TTL_MS)
          }
        });
        return ok({ pairingId: pairing.id, pairingCode, deviceToken, ...pairingExpiry(pairing.expiresAt) });
      } catch (error) {
        if (!isPairingCodeCollision(error)) throw error;
      }
    }
    return fail("Could not allocate a pairing code. Try again.", 503);
  } catch (error) {
    return handleRouteError(error);
  }
}
