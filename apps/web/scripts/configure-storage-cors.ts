import { PutBucketCorsCommand, S3Client } from "@aws-sdk/client-s3";
import { storageCorsOrigins } from "../lib/storage-cors-config";

function requiredEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

const allowedOrigins = storageCorsOrigins(requiredEnv("APP_URL"), process.env.STORAGE_CORS_ORIGINS);
const forcePathStyle = ["1", "true", "yes"].includes((process.env.STORAGE_FORCE_PATH_STYLE ?? "false").toLowerCase());
const client = new S3Client({
  endpoint: requiredEnv("STORAGE_ENDPOINT"),
  region: process.env.STORAGE_REGION ?? "auto",
  forcePathStyle,
  credentials: {
    accessKeyId: requiredEnv("STORAGE_ACCESS_KEY_ID"),
    secretAccessKey: requiredEnv("STORAGE_SECRET_ACCESS_KEY")
  }
});

await client.send(new PutBucketCorsCommand({
  Bucket: requiredEnv("STORAGE_BUCKET"),
  CORSConfiguration: {
    CORSRules: [{
      AllowedOrigins: allowedOrigins,
      AllowedMethods: ["PUT", "GET", "HEAD"],
      AllowedHeaders: ["*"],
      ExposeHeaders: ["ETag"],
      MaxAgeSeconds: 3600
    }]
  }
}));

console.log(`Storage CORS ready for ${allowedOrigins.join(", ")}.`);
