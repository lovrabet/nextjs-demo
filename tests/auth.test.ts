import { LovrabetError } from "@lovrabet/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/auth/login/route";
import { GET as me } from "@/app/api/auth/me/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { openSession, SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/session";

const testAccessKey = "ak-test-only-1234567890";
const testSession = { accessKey: testAccessKey, displayName: "demo-user" };
const { createUserClient, getCurrentSession, loginUserInfo } = vi.hoisted(() => ({
  createUserClient: vi.fn(),
  getCurrentSession: vi.fn(),
  loginUserInfo: vi.fn(),
}));

vi.mock("@/lib/lovrabet/client", () => ({ createUserClient }));
vi.mock("@/lib/session.server", () => ({ getCurrentSession }));

function loginRequest(body: unknown = { account: "demo-user", accessKey: testAccessKey }, origin = "http://localhost") {
  return new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "a".repeat(64));
  vi.stubEnv("NODE_ENV", "production");
  createUserClient.mockReturnValue({ app: { loginUserInfo } });
  getCurrentSession.mockResolvedValue(null);
  loginUserInfo.mockResolvedValue({ username: "demo-user", userId: "81" });
});

afterEach(() => vi.unstubAllEnvs());

describe("verified account login", () => {
  it("requires the entered account to match the AK identity and stores only the verified username", async () => {
    const response = await login(loginRequest());

    expect(response.status).toBe(200);
    expect(createUserClient).toHaveBeenCalledWith(testSession);
    expect(loginUserInfo).toHaveBeenCalledWith("https://runtime.lovrabet.com/api/auth");
    await expect(response.json()).resolves.toEqual({ user: { username: "demo-user", credentialMode: "user-ak" } });
    const cookie = response.cookies.get(SESSION_COOKIE);
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: SESSION_TTL_SECONDS });
    await expect(openSession(cookie!.value)).resolves.toEqual(testSession);
  });

  it("rejects an account that does not match the AK identity without a session", async () => {
    const response = await login(loginRequest({ account: "someone-else", accessKey: testAccessKey }));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: { code: "ACCOUNT_MISMATCH", message: "Account does not match User AK" } });
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it.each([null, {}, { username: 42, userId: 81 }])("rejects malformed identity success: %j", async (identity) => {
    loginUserInfo.mockResolvedValueOnce(identity);
    const response = await login(loginRequest());
    expect(response.status).toBe(502);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("maps invalid AK to 401 and clears any stale session", async () => {
    loginUserInfo.mockRejectedValue(new LovrabetError("expired", { status: 401 }));
    const response = await login(loginRequest());
    expect(response.status).toBe(401);
    expect(response.cookies.get(SESSION_COOKIE)).toMatchObject({ value: "", maxAge: 0 });
  });

  it("rejects missing or cross-origin requests before auth", async () => {
    const response = await login(loginRequest(undefined, "https://attacker.example"));
    expect(response.status).toBe(403);
    expect(createUserClient).not.toHaveBeenCalled();
  });
});

describe("session routes", () => {
  it("me returns the verified username and never the AK", async () => {
    getCurrentSession.mockResolvedValue(testSession);
    const response = await me();
    const body = await response.text();
    expect(JSON.parse(body)).toEqual({ user: { username: "demo-user", credentialMode: "user-ak" } });
    expect(body).not.toContain(testAccessKey);
  });

  it("logout clears the session cookie", async () => {
    const response = await logout(new Request("http://localhost/api/auth/logout", { method: "POST", headers: { origin: "http://localhost" } }));
    expect(response.cookies.get(SESSION_COOKIE)).toMatchObject({ value: "", maxAge: 0 });
  });
});
