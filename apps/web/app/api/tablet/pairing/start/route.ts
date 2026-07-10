import { z } from "zod";
import { hmacHash, randomToken, sixDigitCode } from "@/lib/crypto";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

const startSchema = z.object({
  deviceName: z.string().trim().min(1).max(120).default("Grandma's Bedside Tablet"),
  location: z.string().trim().min(1).max(120).default("Hospital bedside"),
  deviceType: z.enum(["BEDSIDE_TABLET", "WHEELCHAIR_TABLET", "OTHER"]).default("BEDSIDE_TABLET"),
  appVersion: z.string().trim().min(1).max(40).default("1.0.0")
});

export async function POST(request: Request) {
  try {
    const body = startSchema.parse(await request.json().catch(() => ({})));
    const pairingCode = sixDigitCode();
    const deviceToken = randomToken(40);
    const pairing = await prisma.pairingCode.create({
      data: {
        codeHash: hmacHash(pairingCode, "PAIRING_SECRET"),
        pendingDeviceTokenHash: hmacHash(deviceToken, "DEVICE_TOKEN_SECRET"),
        deviceName: body.deviceName,
        location: body.location,
        deviceType: body.deviceType,
        appVersion: body.appVersion,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000)
      }
    });
    return ok({ pairingId: pairing.id, pairingCode, deviceToken, expiresAt: pairing.expiresAt });
  } catch (error) {
    return handleRouteError(error);
  }
}
