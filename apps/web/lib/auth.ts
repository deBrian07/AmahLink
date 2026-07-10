import "server-only";

import { cookies, headers } from "next/headers";
import type { User } from "@prisma/client";
import { prisma } from "./prisma";
import { hmacHash, randomToken } from "./crypto";
import { fail } from "./json";

export const SESSION_COOKIE = "amahlink_session";
export const CSRF_COOKIE = "amahlink_csrf";
const SESSION_DAYS = 14;

export async function createSession(userId: string) {
  const token = randomToken(36);
  const csrf = randomToken(24);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({
    data: {
      userId,
      tokenHash: hmacHash(token),
      expiresAt
    }
  });

  const cookieStore = await cookies();
  const secure = process.env.NODE_ENV === "production";
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    expires: expiresAt,
    path: "/"
  });
  cookieStore.set(CSRF_COOKIE, csrf, {
    httpOnly: false,
    sameSite: "lax",
    secure,
    expires: expiresAt,
    path: "/"
  });
}

export async function destroySession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.updateMany({
      where: { tokenHash: hmacHash(token), revokedAt: null },
      data: { revokedAt: new Date() }
    });
  }
  cookieStore.delete(SESSION_COOKIE);
  cookieStore.delete(CSRF_COOKIE);
}

export async function getCurrentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hmacHash(token) },
    include: { user: true }
  });
  if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
  return session.user;
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    throw fail("Authentication required", 401);
  }
  return user;
}

export async function requireCsrf() {
  const method = (await headers()).get("x-forwarded-method");
  void method;
  const headerValue = (await headers()).get("x-csrf-token");
  const cookieValue = (await cookies()).get(CSRF_COOKIE)?.value;
  if (!headerValue || !cookieValue || headerValue !== cookieValue) {
    throw fail("CSRF validation failed", 403);
  }
}

export async function requireUserForMutation(): Promise<User> {
  await requireCsrf();
  return requireUser();
}
