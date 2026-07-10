import { checkStorage } from "@/lib/storage";
import { ok } from "@/lib/json";

export async function GET() {
  let database = "ok";
  let storage = "ok";
  try {
    const { prisma } = await import("@/lib/prisma");
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "error";
  }
  try {
    await checkStorage();
  } catch {
    storage = "error";
  }

  return ok({
    status: database === "ok" ? "ok" : "degraded",
    database,
    storage,
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version ?? "1.0.0"
  });
}
