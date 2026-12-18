import { requireDevice } from "@/lib/device-auth";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { wellnessSnapshotSchema } from "@/lib/wellness";

const maxRequestBytes = 1024 * 1024;

async function readSnapshot(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw fail("Missing request body");

  let bytesRead = 0;
  const decoder = new TextDecoder();
  let body = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytesRead += chunk.value.byteLength;
      if (bytesRead > maxRequestBytes) {
        await reader.cancel();
        throw fail("Wellness snapshot is too large", 413);
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    body += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw fail("Malformed JSON");
  }
  return wellnessSnapshotSchema.parse(json);
}

export async function POST(request: Request) {
  try {
    const device = await requireDevice();
    if (device.deviceType !== "BEDSIDE_TABLET") return fail("Bedside tablet required", 403);
    const { collectedAt, ...readings } = await readSnapshot(request);
    const collectionTime = new Date(collectedAt);

    const accepted = await prisma.$transaction(async (tx) => {
      // Coordinate with unpair and concurrent uploads using the paired device row.
      const deviceRows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "Device"
        WHERE "id" = ${device.id}::uuid
          AND "tokenHash" = ${device.tokenHash}
          AND "pairedAt" IS NOT NULL
        FOR UPDATE
      `;
      if (deviceRows.length === 0) throw fail("Invalid device token", 401);

      const current = await tx.deviceWellnessSnapshot.findUnique({
        where: { deviceId: device.id },
        select: { collectedAt: true }
      });
      if (current && current.collectedAt >= collectionTime) return false;

      const snapshot = { collectedAt: collectionTime, receivedAt: new Date(), readings };
      await tx.deviceWellnessSnapshot.upsert({
        where: { deviceId: device.id },
        create: { deviceId: device.id, ...snapshot },
        update: snapshot
      });
      return true;
    });
    return ok({ accepted }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleRouteError(error);
  }
}
