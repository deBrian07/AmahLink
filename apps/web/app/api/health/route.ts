import { ok } from "@/lib/json";

export async function GET() {
  return ok({
    status: "ok",
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version ?? "1.0.0"
  });
}
