import { changePasswordSchema } from "@amahlink/validation";
import { audit } from "@/lib/audit";
import { requireUserForMutation } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const user = await requireUserForMutation();
    const body = changePasswordSchema.parse(await request.json());
    if (!(await verifyPassword(body.currentPassword, user.passwordHash))) {
      return fail("Current password is incorrect", 403);
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(body.newPassword) }
    });
    await audit({ action: "CHANGE_PASSWORD", userId: user.id });
    return ok({ changed: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
