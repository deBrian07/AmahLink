import { requireDevice } from "@/lib/device-auth";
import { transitionCommand } from "@/lib/commands";
import { handleRouteError, ok } from "@/lib/json";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const device = await requireDevice();
    const { id } = await context.params;
    const command = await transitionCommand(id, device.id, "ACKNOWLEDGED");
    return ok({ command });
  } catch (error) {
    return handleRouteError(error);
  }
}
