import { LovrabetError } from "@lovrabet/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z, type ZodType } from "zod";
import {
  assertSameOrigin,
  HttpError,
  jsonError,
  parseJson,
  toErrorResponse,
} from "@/lib/http";
import { SESSION_COOKIE } from "@/lib/session";
import * as http from "@/lib/http";

const parseUpstream = (http as typeof http & {
  parseUpstream?: <T>(value: unknown, schema: ZodType<T>) => T;
}).parseUpstream;

afterEach(() => {
  vi.unstubAllEnvs();
});

async function expectError(
  response: Response,
  status: number,
  code: string,
  message: string,
) {
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ error: { code, message } });
}

async function parseFailureResponse(request: Request, schema: ZodType) {
  try {
    await parseJson(request, schema);
  } catch (error) {
    return toErrorResponse(error);
  }
  throw new Error("Expected JSON parsing to fail");
}

describe("HTTP error responses", () => {
  it("maps an invalid Lovrabet identity to 401 and clears the HttpOnly session cookie", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = toErrorResponse(new LovrabetError("denied", { status: 401 }));

    await expectError(response, 401, "LOVRABET_UNAUTHENTICATED", "Lovrabet User AK is invalid or expired");
    expect(response.cookies.get(SESSION_COOKIE)).toMatchObject({
      value: "",
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: 0,
    });
  });

  it("preserves Lovrabet permission failures as 403 without clearing the session", async () => {
    const response = toErrorResponse(new LovrabetError("denied", { status: 403 }));

    await expectError(response, 403, "LOVRABET_FORBIDDEN", "The current Lovrabet user has no permission for this resource");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("maps Lovrabet 404 and 429 failures to stable errors", async () => {
    await expectError(
      toErrorResponse(new LovrabetError("missing", { status: 404 })),
      404,
      "LOVRABET_NOT_FOUND",
      "Lovrabet resource not found",
    );
    await expectError(
      toErrorResponse(new LovrabetError("limited", { status: 429 })),
      429,
      "LOVRABET_RATE_LIMITED",
      "Too many Lovrabet requests, please retry later",
    );
  });

  it("maps Lovrabet 503 to an unavailable response", async () => {
    const response = toErrorResponse(new LovrabetError("unavailable", { status: 503 }));

    await expectError(response, 503, "LOVRABET_UNAVAILABLE", "Lovrabet service is temporarily unavailable, please retry later");
  });

  it("hides unexpected Lovrabet and internal failure details", async () => {
    await expectError(
      toErrorResponse(new LovrabetError("upstream detail", { status: 500 })),
      502,
      "LOVRABET_UPSTREAM_ERROR",
      "Lovrabet call failed",
    );
    await expectError(
      toErrorResponse(new Error("internal detail")),
      500,
      "INTERNAL_ERROR",
      "Server processing failed",
    );
  });

  it("clears the session for any explicit 401 HTTP error", async () => {
    const response = jsonError(401, "UNAUTHENTICATED", "Please sign in first");

    await expectError(response, 401, "UNAUTHENTICATED", "Please sign in first");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.cookies.get(SESSION_COOKIE)?.maxAge).toBe(0);
  });

  it("preserves explicit non-401 HTTP errors", async () => {
    const response = toErrorResponse(new HttpError(400, "INVALID_REQUEST", "Invalid request parameters"));

    await expectError(response, 400, "INVALID_REQUEST", "Invalid request parameters");
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});

describe("upstream response parsing", () => {
  it("returns data parsed by the supplied Zod schema", () => {
    const schema = z.object({ name: z.string().trim().min(1) });

    expect(parseUpstream?.({ name: "  示例  " }, schema)).toEqual({ name: "示例" });
  });

  it("maps malformed upstream data to a stable 502 error", async () => {
    let response: Response | undefined;
    try {
      parseUpstream?.(null, z.object({ tableData: z.array(z.unknown()) }));
    } catch (error) {
      expect(error).toBeInstanceOf(HttpError);
      response = toErrorResponse(error);
    }

    expect(response).toBeDefined();
    await expectError(
      response!,
      502,
      "INVALID_UPSTREAM_RESPONSE",
      "Invalid data format returned by Lovrabet",
    );
  });
});

describe("request boundaries", () => {
  it("accepts a matching Origin", () => {
    const request = new Request("https://store.example/api/resource", {
      headers: { origin: "https://store.example" },
    });

    expect(() => assertSameOrigin(request)).not.toThrow();
  });

  it.each([undefined, "https://attacker.example"])(
    "rejects a missing or different Origin: %s",
    (origin) => {
      const request = new Request("https://store.example/api/resource", {
        headers: origin ? { origin } : undefined,
      });

      try {
        assertSameOrigin(request);
        throw new Error("Expected Origin validation to fail");
      } catch (error) {
        expect(error).toBeInstanceOf(HttpError);
        expect(error).toMatchObject({ status: 403, code: "CSRF_REJECTED" });
      }
    },
  );

  it("parses valid JSON with the supplied Zod schema", async () => {
    const schema = z.object({ name: z.string().trim().min(1) }).strict();
    const request = new Request("https://store.example/api/resource", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "  示例  " }),
    });

    await expect(parseJson(request, schema)).resolves.toEqual({ name: "示例" });
  });

  it("returns 400 for malformed JSON", async () => {
    const request = new Request("https://store.example/api/resource", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not-json",
    });

    const response = await parseFailureResponse(request, z.object({ name: z.string() }));
    await expectError(response, 400, "INVALID_REQUEST", "Invalid request parameters");
  });

  it("returns 400 when JSON does not satisfy the Zod schema", async () => {
    const request = new Request("https://store.example/api/resource", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "", unknown: true }),
    });

    const response = await parseFailureResponse(
      request,
      z.object({ name: z.string().min(1) }).strict(),
    );
    await expectError(response, 400, "INVALID_REQUEST", "Invalid request parameters");
  });
});
