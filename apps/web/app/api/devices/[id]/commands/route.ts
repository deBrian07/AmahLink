import { createCommandSchema } from "@amahlink/validation";
import { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { requireUserForMutation } from "@/lib/auth";
import { expireOldCommands } from "@/lib/commands";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserForMutation();
    const { id } = await context.params;
    const body = createCommandSchema.parse(await request.json());
    await expireOldCommands(id);
    const idem = request.headers.get("idempotency-key");
    if (idem) {
      const existing = await prisma.deviceCommand.findUnique({ where: { idempotencyKey: `${id}:${idem}` } });
      if (existing) return ok({ command: existing });
    }
    const command = await prisma.deviceCommand.create({
      data: {
        deviceId: id,
        type: body.type,
        payloadJson: body.payload as Prisma.InputJsonValue,
        idempotencyKey: idem ? `${id}:${idem}` : undefined,
        expiresAt: new Date(Date.now() + body.expiresInSeconds * 1000)
      }
    });
    await audit({ action: "CREATE_COMMAND", userId: user.id, deviceId: id, metadata: { commandId: command.id, type: command.type } });
    return ok({ command });
  } catch (error) {
    return handleRouteError(error);
  }
}
