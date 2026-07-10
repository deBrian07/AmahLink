import { z } from "zod";
import { audit } from "@/lib/audit";
import { requireUserForMutation } from "@/lib/auth";
import { hmacHash } from "@/lib/crypto";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

const claimSchema = z.object({
  pairingCode: z.string().regex(/^\d{6}$/),
  deviceName: z.string().trim().min(1).max(120).optional(),
  location: z.string().trim().min(1).max(120).optional()
});

export async function POST(request: Request) {
  try {
    const user = await requireUserForMutation();
    const body = claimSchema.parse(await request.json());
    const pairing = await prisma.pairingCode.findUnique({ where: { codeHash: hmacHash(body.pairingCode, "PAIRING_SECRET") } });
    if (!pairing || pairing.usedAt || pairing.expiresAt < new Date() || !pairing.pendingDeviceTokenHash) {
      return fail("Pairing code is invalid or expired", 401);
    }
    const device = await prisma.device.create({
      data: {
        name: body.deviceName ?? pairing.deviceName ?? "Grandma's Bedside Tablet",
        location: body.location ?? pairing.location ?? "Hospital bedside",
        deviceType: pairing.deviceType ?? "BEDSIDE_TABLET",
        appVersion: pairing.appVersion,
        tokenHash: pairing.pendingDeviceTokenHash,
        pairedAt: new Date(),
        lastSeenAt: new Date()
      }
    });
    await prisma.pairingCode.update({
      where: { id: pairing.id },
      data: { usedAt: new Date(), claimedDeviceId: device.id }
    });
    await audit({ action: "PAIR_TABLET", userId: user.id, deviceId: device.id });
    return ok({ device });
  } catch (error) {
    return handleRouteError(error);
  }
}
