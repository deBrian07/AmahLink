import { destroySession, requireUserForMutation } from "@/lib/auth";
import { handleRouteError, ok } from "@/lib/json";

export async function POST() {
  try {
    await requireUserForMutation();
    await destroySession();
    return ok({ loggedOut: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
