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
    const { device, replacedDeviceId } = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.pairingCode.updateMany({
        where: { id: pairing.id, codeHash: pairing.codeHash, usedAt: null, expiresAt: { equals: pairing.expiresAt, gt: now } },
        data: { usedAt: now }
      });
      if (claimed.count !== 1) throw fail("Pairing code is invalid or expired", 401);

      const deviceType = pairing.deviceType ?? "BEDSIDE_TABLET";
      const replaced = await tx.device.findFirst({
        where: { pairedAt: null, deviceType, schedules: { some: {} } },
        orderBy: { updatedAt: "desc" }
      });
      const created = await tx.device.create({
        data: {
          name: body.deviceName ?? pairing.deviceName ?? "Grandma's Bedside Tablet",
          location: body.location ?? pairing.location ?? "Hospital bedside",
          deviceType,
          appVersion: pairing.appVersion,
          tokenHash: pairing.pendingDeviceTokenHash,
          pairedAt: now,
          lastSeenAt: now,
          manifestRevision: replaced ? replaced.manifestRevision + 1 : 1
        }
      });
      if (replaced) {
        await tx.schedule.updateMany({ where: { deviceId: replaced.id }, data: { deviceId: created.id } });
      }
      await tx.pairingCode.update({ where: { id: pairing.id }, data: { claimedDeviceId: created.id } });
      return { device: created, replacedDeviceId: replaced?.id ?? null };
    });
    await audit({ action: "PAIR_TABLET", userId: user.id, deviceId: device.id, metadata: { replacedDeviceId } });
    return ok({ device });
  } catch (error) {
    return handleRouteError(error);
  }
}
