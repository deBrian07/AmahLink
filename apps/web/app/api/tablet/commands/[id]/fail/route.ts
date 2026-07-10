import { commandFailureSchema } from "@amahlink/validation";
import { requireDevice } from "@/lib/device-auth";
import { transitionCommand } from "@/lib/commands";
import { handleRouteError, ok } from "@/lib/json";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const device = await requireDevice();
    const { id } = await context.params;
    const body = commandFailureSchema.parse(await request.json());
    const command = await transitionCommand(id, device.id, "FAILED", body.failureReason);
    return ok({ command });
  } catch (error) {
    return handleRouteError(error);
  }
}
