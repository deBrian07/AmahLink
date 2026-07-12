import { audit } from "@/lib/audit";
import { requireDevice } from "@/lib/device-auth";
import { handleRouteError, ok } from "@/lib/json";
import { unpairDevice } from "@/lib/unpair-device";

export async function POST() {
  try {
    const device = await requireDevice();
    await unpairDevice(device.id);
    await audit({ action: "UNPAIR_TABLET", deviceId: device.id, metadata: { source: "tablet" } });
    return ok({ unpaired: true, deviceId: device.id });
  } catch (error) {
    return handleRouteError(error);
  }
}
