import { getCurrentUser } from "@/lib/auth";
import { ok } from "@/lib/json";

export async function GET() {
  const user = await getCurrentUser();
  return ok({
    user: user ? { id: user.id, email: user.email, displayName: user.displayName, role: user.role } : null
  });
}
