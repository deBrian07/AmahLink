import { requireDevice } from "@/lib/device-auth";
import { expireOldCommands } from "@/lib/commands";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const device = await requireDevice();
    await expireOldCommands(device.id);
    const commands = await prisma.deviceCommand.findMany({
      where: {
        deviceId: device.id,
        status: { in: ["PENDING", "ACKNOWLEDGED", "RUNNING"] },
        expiresAt: { gt: new Date() }
      },
      orderBy: { createdAt: "asc" },
      take: 20
    });
    return ok({ commands });
  } catch (error) {
    return handleRouteError(error);
  }
}
