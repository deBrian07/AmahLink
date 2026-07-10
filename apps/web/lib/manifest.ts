import "server-only";

import { prisma } from "./prisma";

export async function bumpManifest(deviceIds?: string[]) {
  if (deviceIds?.length) {
    await prisma.device.updateMany({
      where: { id: { in: deviceIds } },
      data: { manifestRevision: { increment: 1 } }
    });
    return;
  }
  await prisma.device.updateMany({
    where: { pairedAt: { not: null } },
    data: { manifestRevision: { increment: 1 } }
  });
}
