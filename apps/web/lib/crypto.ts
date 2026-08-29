import crypto from "node:crypto";
import bcrypt from "bcryptjs";

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sixDigitCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hmacHash(value: string, secretName = "AUTH_SECRET"): string {
  const secret =
    process.env[secretName] ??
    process.env.AUTH_SECRET ??
    (process.env.NODE_ENV === "production" ? "" : "amahlink-dev-only-secret");
  if (!secret) {
    throw new Error(`${secretName} or AUTH_SECRET is required in production`);
  }
  return crypto.createHmac("sha256", secret).update(value).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function sha256Hex(input: Buffer | string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}
