import { tabletPairSchema } from "@amahlink/validation";
import { audit } from "@/lib/audit";
import { hmacHash, randomToken } from "@/lib/crypto";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = tabletPairSchema.parse(await request.json());
    const now = new Date();
    const codeHash = hmacHash(body.pairingCode, "PAIRING_SECRET");
    const pairing = await prisma.pairingCode.findUnique({ where: { codeHash } });
    if (!pairing || pairing.usedAt || pairing.expiresAt < now) {
      return fail("Pairing code is invalid or expired", 401);
    }

    const deviceToken = randomToken(40);
    const { device, replacedDeviceId } = await prisma.$transaction(async (tx) => {
      const claimed = await tx.pairingCode.updateMany({
        where: { id: pairing.id, codeHash, usedAt: null, expiresAt: { equals: pairing.expiresAt, gt: now } },
        data: { usedAt: now }
      });
      if (claimed.count !== 1) throw fail("Pairing code is invalid or expired", 401);

      const replaced = await tx.device.findFirst({
        where: { pairedAt: null, deviceType: body.deviceType, schedules: { some: {} } },
        orderBy: { updatedAt: "desc" }
      });
      const created = await tx.device.create({
        data: {
          name: body.deviceName,
          location: body.location,
          deviceType: body.deviceType,
          appVersion: body.appVersion,
          tokenHash: hmacHash(deviceToken, "DEVICE_TOKEN_SECRET"),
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
    await audit({ action: "PAIR_TABLET", deviceId: device.id, metadata: { replacedDeviceId } });
    return ok({ deviceId: device.id, deviceToken, manifestRevision: device.manifestRevision });
  } catch (error) {
    return handleRouteError(error);
  }
}
