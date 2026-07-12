import { audit } from "@/lib/audit";
import { requireUserForMutation } from "@/lib/auth";
import { fail, handleRouteError, ok } from "@/lib/json";
import { unpairDevice } from "@/lib/unpair-device";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserForMutation();
    const { id } = await context.params;
    const device = await unpairDevice(id);
    if (!device) return fail("Device not found", 404);
    await audit({ action: "UNPAIR_TABLET", userId: user.id, deviceId: id });
    return ok({ unpaired: true, deviceId: id });
  } catch (error) {
    return handleRouteError(error);
  }
}
