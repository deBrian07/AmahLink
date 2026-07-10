import { z } from "zod";
import { requireDevice } from "@/lib/device-auth";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

const reportSchema = z.object({
  revision: z.number().int().nonnegative(),
  completedAt: z.string().datetime()
});

export async function POST(request: Request) {
  try {
    const device = await requireDevice();
    const body = reportSchema.parse(await request.json());
    await prisma.device.update({
      where: { id: device.id },
      data: { lastSuccessfulSyncAt: new Date(body.completedAt), manifestRevision: Math.max(device.manifestRevision, body.revision) }
    });
    return ok({ recorded: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
