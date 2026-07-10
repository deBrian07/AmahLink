import { requireUser } from "@/lib/auth";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await context.params;
    const call = await prisma.callSession.findUnique({ where: { id }, include: { device: true } });
    if (!call) return fail("Call not found", 404);
    return ok({ call });
  } catch (error) {
    return handleRouteError(error);
  }
}
