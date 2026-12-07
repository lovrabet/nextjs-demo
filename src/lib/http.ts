// Shared HTTP error handling and request validation utilities, reused by all Route Handlers.
import { LovrabetError } from "@lovrabet/sdk";
import { NextResponse } from "next/server";
import { type ZodType } from "zod";
import { SESSION_COOKIE } from "./session";

// Expected business error carrying an HTTP status and a stable error code, passed straight to the client.
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

// Build the standard error response body; on 401 also clear the session cookie to drop stale sessions.
export function jsonError(status: number, code: string, message: string) {
  const response = NextResponse.json({ error: { code, message } }, { status });
  if (status === 401) {
    response.cookies.set(SESSION_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
  }
  return response;
}

// Map any exception to a stable error response while hiding upstream/internal details to avoid leaking information.
export function toErrorResponse(error: unknown) {
  if (error instanceof HttpError) {
    return jsonError(error.status, error.code, error.message);
  }
  if (error instanceof LovrabetError) {
    if (error.status === 401) {
      return jsonError(401, "LOVRABET_UNAUTHENTICATED", "Lovrabet User AK is invalid or expired");
    }
    if (error.status === 403) {
      return jsonError(403, "LOVRABET_FORBIDDEN", "The current Lovrabet user has no permission for this resource");
    }
    if (error.status === 404) {
      return jsonError(404, "LOVRABET_NOT_FOUND", "Lovrabet resource not found");
    }
    if (error.status === 429) {
      return jsonError(429, "LOVRABET_RATE_LIMITED", "Too many Lovrabet requests, please retry later");
    }
    if (error.status === 503) {
      return jsonError(503, "LOVRABET_UNAVAILABLE", "Lovrabet service is temporarily unavailable, please retry later");
    }
    return jsonError(502, "LOVRABET_UPSTREAM_ERROR", "Lovrabet call failed");
  }
  return jsonError(500, "INTERNAL_ERROR", "Server processing failed");
}

// Same-origin check (CSRF protection): write operations must carry an Origin header matching the request origin.
export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    throw new HttpError(403, "CSRF_REJECTED", "Invalid request origin");
  }
}

// Parse and validate upstream data; a failure is treated as a bad upstream response (502).
export function parseUpstream<T>(value: unknown, schema: ZodType<T>): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new HttpError(502, "INVALID_UPSTREAM_RESPONSE", "Invalid data format returned by Lovrabet");
  }
  return parsed.data;
}

// Parse and validate the request JSON body; parse errors or invalid fields return 400.
export async function parseJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  try {
    return schema.parse(await request.json());
  } catch {
    throw new HttpError(400, "INVALID_REQUEST", "Invalid request parameters");
  }
}
