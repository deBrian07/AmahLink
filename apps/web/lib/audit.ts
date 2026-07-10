import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export async function audit(input: {
  action: string;
  userId?: string | null;
  deviceId?: string | null;
  mediaAssetId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  await prisma.auditLog.create({
    data: {
      action: input.action,
      userId: input.userId ?? undefined,
      deviceId: input.deviceId ?? undefined,
      mediaAssetId: input.mediaAssetId ?? undefined,
      metadataJson: (input.metadata ?? {}) as Prisma.InputJsonValue
    }
  });
}
