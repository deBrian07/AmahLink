import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const TABLET_PAIRING_TTL_MS = 10 * 60 * 1000;
export const PAIRING_CODE_ATTEMPTS = 5;

export function pairingExpiry(expiresAt: Date) {
  return { expiresAt, expiresInMs: Math.max(0, expiresAt.getTime() - Date.now()) };
}

export function isPairingCodeCollision(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function claimedPairingStatus(deviceId: string) {
  const device = await prisma.device.findUnique({ where: { id: deviceId } });
  return { paired: true, expired: false, deviceId, manifestRevision: device?.manifestRevision ?? 1 };
}
