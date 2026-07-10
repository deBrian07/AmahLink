import { z } from "zod";
import { requireUserForMutation, requireUser } from "@/lib/auth";
import { handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

const updateDeviceSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  location: z.string().trim().min(1).max(120).optional()
});

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await context.params;
    const device = await prisma.device.findUnique({
      where: { id },
      include: {
        currentMedia: true,
        mediaStates: { include: { mediaVersion: { include: { mediaAsset: true } } } },
        schedules: true
      }
    });
    return ok({ device });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUserForMutation();
    const { id } = await context.params;
    const body = updateDeviceSchema.parse(await request.json());
    const device = await prisma.device.update({ where: { id }, data: body });
    return ok({ device });
  } catch (error) {
    return handleRouteError(error);
  }
}
