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
    const device = await prisma.device.create({
      data: {
        name: body.deviceName,
        location: body.location,
        deviceType: body.deviceType,
        appVersion: body.appVersion,
        tokenHash: hmacHash(deviceToken, "DEVICE_TOKEN_SECRET"),
        pairedAt: now,
        lastSeenAt: now
      }
    });
    await prisma.pairingCode.update({ where: { id: pairing.id }, data: { usedAt: now } });
    await audit({ action: "PAIR_TABLET", deviceId: device.id });
    return ok({ deviceId: device.id, deviceToken, manifestRevision: device.manifestRevision });
  } catch (error) {
    return handleRouteError(error);
  }
}
