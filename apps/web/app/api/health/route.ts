import { ok } from "@/lib/json";

export async function GET() {
  return ok({
    status: "ok",
    livekitConfigured: Boolean(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET),
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version ?? "1.0.0"
  });
}
