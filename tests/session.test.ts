import { createHash } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  openSession,
  sealSession,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
} from "@/lib/session";
import { getCurrentSession, requireSession } from "@/lib/session.server";
import { toErrorResponse } from "@/lib/http";

const { cookieGet } = vi.hoisted(() => ({ cookieGet: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: cookieGet }),
}));

const fakeSession = { accessKey: "ak-test-secret", displayName: "测试用户" };

function sessionKey(secret = "a".repeat(64)) {
  return createHash("sha256").update(secret).digest();
}

async function encryptSessionToken({
  alg = "dir",
  enc = "A256GCM",
  payload = fakeSession,
  issuedAt,
  expirationTime,
}: {
  alg?: string;
  enc?: string;
  payload?: Record<string, unknown>;
  issuedAt?: number;
  expirationTime?: number;
} = {}) {
  const jwt = new EncryptJWT(payload).setProtectedHeader({ alg, enc });
  if (issuedAt !== undefined) jwt.setIssuedAt(issuedAt);
  if (expirationTime !== undefined) jwt.setExpirationTime(expirationTime);
  return jwt.encrypt(sessionKey());
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "a".repeat(64));
  cookieGet.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("encrypted sessions", () => {
  it("round-trips a user session without exposing the plaintext AK", async () => {
    const token = await sealSession(fakeSession);

    expect(token).not.toContain(fakeSession.accessKey);
    await expect(openSession(token)).resolves.toEqual(fakeSession);
    expect(SESSION_COOKIE).toBe("lrb_session");
  });

  it("uses direct A256GCM encryption with an eight-hour expiration", async () => {
    const token = await sealSession(fakeSession);
    const protectedHeader = JSON.parse(
      Buffer.from(token.split(".")[0], "base64url").toString("utf8"),
    ) as { alg?: string; enc?: string };
    const key = createHash("sha256").update("a".repeat(64)).digest();
    const { payload } = await jwtDecrypt(token, key);

    expect(protectedHeader).toMatchObject({ alg: "dir", enc: "A256GCM" });
    expect(payload.exp! - payload.iat!).toBe(8 * 60 * 60);
    expect(SESSION_TTL_SECONDS).toBe(8 * 60 * 60);
  });

  it("rejects tampering", async () => {
    const token = await sealSession(fakeSession);
    const segments = token.split(".");
    segments[3] = `${segments[3][0] === "A" ? "B" : "A"}${segments[3].slice(1)}`;

    await expect(openSession(segments.join("."))).rejects.toThrow();
  });

  it("rejects an expired session", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const token = await sealSession(fakeSession);

    vi.setSystemTime(Date.now() + (SESSION_TTL_SECONDS + 1) * 1000);
    await expect(openSession(token)).rejects.toThrow();
  });
});

describe("session decryption policy", () => {
  it("rejects a key management algorithm other than dir", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await encryptSessionToken({
      alg: "A256KW",
      issuedAt: now,
      expirationTime: now + SESSION_TTL_SECONDS,
    });

    await expect(openSession(token)).rejects.toThrow();
  });

  it("rejects a content encryption algorithm other than A256GCM", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await encryptSessionToken({
      enc: "A128CBC-HS256",
      issuedAt: now,
      expirationTime: now + SESSION_TTL_SECONDS,
    });

    await expect(openSession(token)).rejects.toThrow();
  });

  it("rejects a token without exp", async () => {
    const token = await encryptSessionToken({
      issuedAt: Math.floor(Date.now() / 1000),
    });

    await expect(openSession(token)).rejects.toThrow();
  });

  it("rejects a token without iat", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await encryptSessionToken({ expirationTime: now + SESSION_TTL_SECONDS });

    await expect(openSession(token)).rejects.toThrow();
  });

  it("rejects an unexpired token issued more than eight hours ago", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await encryptSessionToken({
      issuedAt: now - SESSION_TTL_SECONDS - 60,
      expirationTime: now + 60,
    });

    await expect(openSession(token)).rejects.toThrow();
  });
});

describe("Next.js cookie sessions", () => {
  it("returns null when the session cookie is absent", async () => {
    cookieGet.mockReturnValue(undefined);

    await expect(getCurrentSession()).resolves.toBeNull();
    expect(cookieGet).toHaveBeenCalledWith(SESSION_COOKIE);
  });

  it("opens a valid session from the Next.js cookie store", async () => {
    cookieGet.mockReturnValue({ value: await sealSession(fakeSession) });

    await expect(getCurrentSession()).resolves.toEqual(fakeSession);
    await expect(requireSession()).resolves.toEqual(fakeSession);
  });

  it("treats an invalid cookie as no current session", async () => {
    cookieGet.mockReturnValue({ value: "not-a-valid-jwe" });

    await expect(getCurrentSession()).resolves.toBeNull();
    await expect(requireSession()).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
  });

  it.each([
    { label: "missing", secret: null },
    { label: "too short", secret: "short" },
  ])("propagates a $label SESSION_SECRET as a configuration error and 500", async ({ secret }) => {
    if (secret === null) delete process.env.SESSION_SECRET;
    else vi.stubEnv("SESSION_SECRET", secret);
    cookieGet.mockReturnValue({ value: "not-a-valid-jwe" });

    const error = await getCurrentSession().catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(Error);

    const { SessionConfigurationError: ConfigurationError } = await import("@/lib/session");
    expect(ConfigurationError).toBeDefined();
    expect(error).toBeInstanceOf(ConfigurationError);
    await expect(requireSession()).rejects.toBeInstanceOf(ConfigurationError);

    const response = toErrorResponse(error);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Server processing failed" },
    });
  });

  it("treats a session encrypted with another valid key as unauthenticated", async () => {
    cookieGet.mockReturnValue({ value: await sealSession(fakeSession) });
    vi.stubEnv("SESSION_SECRET", "b".repeat(64));

    await expect(getCurrentSession()).resolves.toBeNull();
    await expect(requireSession()).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
  });

  it("treats an expired cookie session as unauthenticated", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    cookieGet.mockReturnValue({ value: await sealSession(fakeSession) });
    vi.setSystemTime(Date.now() + (SESSION_TTL_SECONDS + 1) * 1000);

    await expect(getCurrentSession()).resolves.toBeNull();
    await expect(requireSession()).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
  });

  it("treats a session with an invalid payload as unauthenticated", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await encryptSessionToken({
      payload: { accessKey: "", displayName: "测试用户" },
      issuedAt: now,
      expirationTime: now + SESSION_TTL_SECONDS,
    });
    cookieGet.mockReturnValue({ value: token });

    await expect(getCurrentSession()).resolves.toBeNull();
    await expect(requireSession()).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
  });

  it("requires authentication when no valid session exists", async () => {
    cookieGet.mockReturnValue(undefined);

    await expect(requireSession()).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
      message: "Please sign in first",
    });
  });
});
