import { LovrabetError } from "@lovrabet/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as executeGrowthQuality } from "@/app/api/bff/growth-quality/route";
import { HttpError } from "@/lib/http";

const { createUserClient, requireSession, execute } = vi.hoisted(() => ({
  createUserClient: vi.fn(),
  requireSession: vi.fn(),
  execute: vi.fn(),
}));

vi.mock("@/lib/session.server", () => ({ requireSession }));
vi.mock("@/lib/lovrabet/client", () => ({ createUserClient }));

const testSession = { accessKey: "ak-test-only-growth", displayName: "测试用户" };
const growthQuality = {
  sceneCode: "01",
  asOf: "2026-11-02T10:00:00+08:00",
  ruleVersion: "retail-growth-quality-v1",
  inputFingerprint: "fingerprint",
  scope: { mode: "demo_full_view", period: "2026-10", comparePeriod: "2026-09", currency: "CNY" },
  coverage: { complete: true, missing: [], partial: [], notes: [] },
  metrics: {
    companyGrowthBps: { value: 1200, unit: "bps", definition: "全渠道净销售环比", complete: true },
  },
  details: { channelSales: [] },
  limitations: [],
  blockedActions: [],
};

function request(body: unknown = {}, origin: string | null = "http://localhost") {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (origin !== null) headers.origin = origin;
  return new Request("http://localhost/api/bff/growth-quality", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  requireSession.mockResolvedValue(testSession);
  createUserClient.mockReturnValue({ bff: { execute } });
  execute.mockResolvedValue(growthQuality);
});

describe("growth quality BFF", () => {
  it("calls only retailGrowthQuality with fixed read-only defaults", async () => {
    const response = await executeGrowthQuality(request());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: growthQuality });
    expect(requireSession).toHaveBeenCalledTimes(1);
    expect(createUserClient).toHaveBeenCalledWith(testSession);
    expect(execute).toHaveBeenCalledWith({
      scriptName: "retailGrowthQuality",
      params: {
        businessParams: { period: "2026-10", comparePeriod: "2026-09", currency: "CNY" },
      },
    });
  });

  it("forwards valid periods without allowing another function or persistence", async () => {
    const response = await executeGrowthQuality(request({ period: "2026-08", comparePeriod: "2026-07" }));

    expect(response.status).toBe(200);
    expect(execute).toHaveBeenCalledWith({
      scriptName: "retailGrowthQuality",
      params: {
        businessParams: { period: "2026-08", comparePeriod: "2026-07", currency: "CNY" },
      },
    });
  });

  it.each([
    { period: "2026-13" },
    { comparePeriod: "invalid" },
    { currency: "USD" },
    { scriptName: "getRetailWorkspace" },
    { persist: true },
  ])("rejects unsupported request fields: %j", async (body) => {
    const response = await executeGrowthQuality(request(body));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: { code: "INVALID_REQUEST", message: "Invalid request parameters" },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it.each([null, "https://attacker.example"])("rejects missing or cross-origin requests: %s", async (origin) => {
    const response = await executeGrowthQuality(request({}, origin));

    expect(response.status).toBe(403);
    expect(requireSession).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns 401 without calling Lovrabet when no session exists", async () => {
    requireSession.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Please sign in first"));

    const response = await executeGrowthQuality(request());

    expect(response.status).toBe(401);
    expect(createUserClient).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it("preserves a Lovrabet 403 without a privileged fallback", async () => {
    execute.mockRejectedValue(new LovrabetError("denied", { status: 403 }));

    const response = await executeGrowthQuality(request());

    expect(response.status).toBe(403);
    expect(createUserClient).toHaveBeenCalledWith(testSession);
  });

  it.each([
    null,
    {},
    { ...growthQuality, scope: null },
    { ...growthQuality, coverage: { complete: true } },
    { ...growthQuality, metrics: null },
    { ...growthQuality, metrics: { revenue: { value: "bad", unit: "cent", definition: "x", complete: true } } },
  ])("rejects malformed upstream success payloads: %j", async (upstream) => {
    execute.mockResolvedValueOnce(upstream);

    const response = await executeGrowthQuality(request());

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: { code: "INVALID_UPSTREAM_RESPONSE", message: "Invalid data format returned by Lovrabet" },
    });
  });
});
