import "server-only";

import { HeadBucketCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, requiredEnv } from "./env";

let client: S3Client | null = null;

function forcePathStyle() {
  return ["1", "true", "yes"].includes(env("STORAGE_FORCE_PATH_STYLE", "false").toLowerCase());
}

export function storageClient() {
  if (client) return client;
  client = new S3Client({
    endpoint: requiredEnv("STORAGE_ENDPOINT"),
    region: env("STORAGE_REGION", "auto"),
    forcePathStyle: forcePathStyle(),
    credentials: {
      accessKeyId: requiredEnv("STORAGE_ACCESS_KEY_ID"),
      secretAccessKey: requiredEnv("STORAGE_SECRET_ACCESS_KEY")
    }
  });
  return client;
}

export async function presignPutObject(input: { key: string; mimeType: string; sizeBytes: number }) {
  const command = new PutObjectCommand({
    Bucket: requiredEnv("STORAGE_BUCKET"),
    Key: input.key,
    ContentType: input.mimeType,
    ContentLength: input.sizeBytes
  });
  return getSignedUrl(storageClient(), command, { expiresIn: 10 * 60 });
}

export async function presignGetObject(key: string) {
  const command = new GetObjectCommand({
    Bucket: requiredEnv("STORAGE_BUCKET"),
    Key: key
  });
  return getSignedUrl(storageClient(), command, { expiresIn: 15 * 60 });
}

export async function checkStorage() {
  await storageClient().send(new HeadBucketCommand({ Bucket: requiredEnv("STORAGE_BUCKET") }));
}
