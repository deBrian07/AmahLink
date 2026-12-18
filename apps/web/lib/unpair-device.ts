import "server-only";

import { prisma } from "./prisma";

export async function unpairDevice(deviceId: string) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.device.findUnique({ where: { id: deviceId } });
    if (!current) return null;
    if (!current.pairedAt) return current;

    const now = new Date();
    await tx.deviceCommand.updateMany({
      where: { deviceId, status: { in: ["PENDING", "ACKNOWLEDGED", "RUNNING"] } },
      data: { status: "FAILED", completedAt: now, failureReason: "Device was unpaired" }
    });
    await tx.callSession.updateMany({
      where: { deviceId, status: { in: ["CREATED", "RINGING", "CONNECTING", "ACTIVE"] } },
      data: { status: "ENDED", endedAt: now, endReason: "Device was unpaired" }
    });
    const unpaired = await tx.device.update({
      where: { id: deviceId },
      data: {
        tokenHash: null,
        pairedAt: null,
        currentMediaId: null,
        playbackState: "IDLE",
        presenceState: "UNKNOWN",
        presenceUpdatedAt: null
      }
    });
    await tx.deviceWellnessSnapshot.deleteMany({ where: { deviceId } });
    return unpaired;
  });
}
