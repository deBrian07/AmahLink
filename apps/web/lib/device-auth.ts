import "server-only";

import { headers } from "next/headers";
import type { Device } from "@prisma/client";
import { prisma } from "./prisma";
import { hmacHash } from "./crypto";
import { fail } from "./json";

export async function requireDevice(): Promise<Device> {
  const auth = (await headers()).get("authorization") ?? "";
  const [scheme, token] = auth.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    throw fail("Device authentication required", 401);
  }
  const device = await prisma.device.findUnique({
    where: { tokenHash: hmacHash(token, "DEVICE_TOKEN_SECRET") }
  });
  if (!device || !device.pairedAt) {
    throw fail("Invalid device token", 401);
  }
  return device;
}
