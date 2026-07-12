import "server-only";

import { AccessToken } from "livekit-server-sdk";
import { requiredEnv } from "./env";

export function requireLiveKitConfig() {
  const url = requiredEnv("LIVEKIT_URL");
  if (!url.startsWith("wss://")) throw new Error("LIVEKIT_URL must begin with wss://");
  return {
    url,
    apiKey: requiredEnv("LIVEKIT_API_KEY"),
    apiSecret: requiredEnv("LIVEKIT_API_SECRET")
  };
}

export async function createLiveKitToken({
  roomName,
  identity,
  displayName
}: {
  roomName: string;
  identity: string;
  displayName: string;
}) {
  const config = requireLiveKitConfig();
  const token = new AccessToken(config.apiKey, config.apiSecret, {
    identity,
    name: displayName,
    ttl: "10m"
  });
  token.addGrant({ roomJoin: true, room: roomName, canPublish: true, canSubscribe: true });
  return { url: config.url, token: await token.toJwt() };
}
