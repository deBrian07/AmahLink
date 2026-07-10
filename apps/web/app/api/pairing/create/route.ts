import { createPairingCodeSchema } from "@amahlink/validation";
import { audit } from "@/lib/audit";
import { requireUserForMutation } from "@/lib/auth";
import { hmacHash, sixDigitCode } from "@/lib/crypto";
import { created, handleRouteError } from "@/lib/json";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const user = await requireUserForMutation();
    createPairingCodeSchema.parse(await request.json().catch(() => ({})));
    const code = sixDigitCode();
    const pairing = await prisma.pairingCode.create({
      data: {
        codeHash: hmacHash(code, "PAIRING_SECRET"),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000)
      }
    });
    await audit({ action: "CREATE_PAIRING_CODE", userId: user.id, metadata: { pairingId: pairing.id } });
    return created({ pairingCode: code, expiresAt: pairing.expiresAt });
  } catch (error) {
    return handleRouteError(error);
  }
}
