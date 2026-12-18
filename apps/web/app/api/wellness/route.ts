import { requireUser } from "@/lib/auth";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requireUser();
    const device = await prisma.device.findFirst({
      where: { deviceType: "BEDSIDE_TABLET", pairedAt: { not: null }, tokenHash: { not: null } },
      orderBy: { pairedAt: "desc" },
      select: { wellnessSnapshot: true }
    });
    const stored = device?.wellnessSnapshot;
    const readings = stored?.readings;
    const snapshot = stored && readings && typeof readings === "object" && !Array.isArray(readings)
      ? { ...readings, collectedAt: stored.collectedAt, receivedAt: stored.receivedAt }
      : null;
    return ok({ snapshot }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleRouteError(error);
  }
}
