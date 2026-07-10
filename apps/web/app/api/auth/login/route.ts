import { headers } from "next/headers";
import { loginSchema } from "@amahlink/validation";
import { audit } from "@/lib/audit";
import { createSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { checkLoginRateLimit, clearLoginRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const body = loginSchema.parse(await request.json());
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const rateKey = `${ip}:${body.email}`;
    checkLoginRateLimit(rateKey);

    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      await audit({ action: "LOGIN_FAILED", metadata: { email: body.email } });
      return fail("Invalid email or password", 401);
    }

    await createSession(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await audit({ action: "LOGIN", userId: user.id });
    clearLoginRateLimit(rateKey);
    return ok({ user: { id: user.id, email: user.email, displayName: user.displayName, role: user.role } });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Too many")) {
      return fail(error.message, 429);
    }
    return handleRouteError(error);
  }
}
