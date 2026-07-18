import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(message: string, readonly status: number, readonly details?: unknown) {
    super(message);
    this.name = "HttpError";
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(toJson({ ok: true, data }), init);
}

export function created<T>(data: T) {
  return ok(data, { status: 201 });
}

export function fail(message: string, status = 400, details?: unknown) {
  return NextResponse.json(toJson({ ok: false, error: { message, details } }), { status });
}

export function handleRouteError(error: unknown) {
  if (error instanceof ZodError) {
    console.warn(JSON.stringify({
      level: "warn",
      event: "request_validation_failed",
      issues: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }))
    }));
    return fail("Invalid request", 422, error.flatten());
  }
  if (error instanceof HttpError) {
    return fail(error.message, error.status, error.details);
  }
  if (error instanceof Response) {
    return error;
  }
  console.error(JSON.stringify({ level: "error", event: "route_error", message: error instanceof Error ? error.message : String(error) }));
  return fail("Internal server error", 500);
}

export function toJson(value: unknown): unknown {
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toJson);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toJson(item)]));
  }
  return value;
}
