const attempts = new Map<string, { count: number; resetAt: number }>();

export function checkLoginRateLimit(key: string) {
  const now = Date.now();
  const existing = attempts.get(key);
  if (!existing || existing.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return;
  }
  existing.count += 1;
  if (existing.count > 8) {
    throw new Error("Too many login attempts. Try again later.");
  }
}

export function clearLoginRateLimit(key: string) {
  attempts.delete(key);
}
