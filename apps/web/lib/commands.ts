import type { CommandStatus } from "@prisma/client";
import { prisma } from "./prisma";

export async function expireOldCommands(deviceId?: string) {
  await prisma.deviceCommand.updateMany({
    where: {
      deviceId,
      status: { in: ["PENDING", "ACKNOWLEDGED", "RUNNING"] },
      expiresAt: { lt: new Date() }
    },
    data: { status: "EXPIRED", failureReason: "Command expired before completion" }
  });
}

export async function transitionCommand(id: string, deviceId: string, status: CommandStatus, failureReason?: string) {
  const now = new Date();
  return prisma.deviceCommand.update({
    where: { id, deviceId },
    data: {
      status,
      acknowledgedAt: status === "ACKNOWLEDGED" ? now : undefined,
      startedAt: status === "RUNNING" ? now : undefined,
      completedAt: status === "COMPLETED" || status === "FAILED" ? now : undefined,
      failureReason
    }
  });
}
