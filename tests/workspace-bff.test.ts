import { LovrabetError } from "@lovrabet/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as executeWorkspace } from "@/app/api/bff/workspace/route";
import { HttpError } from "@/lib/http";
import type { RetailWorkspace } from "@/lib/lovrabet/catalog";

const { createUserClient, requireSession, bffExecute } = vi.hoisted(() => ({
  createUserClient: vi.fn(),
  requireSession: vi.fn(),
  bffExecute: vi.fn(),
}));

vi.mock("@/lib/session.server", () => ({ requireSession }));
vi.mock("@/lib/lovrabet/client", () => ({ createUserClient }));

const testSession = { accessKey: "ak-test-only-workspace-bff", displayName: "测试用户" };
const workspace = {
  filters: { period: "2026-10", comparePeriod: "2026-09", view: "company" },
  coverage: { complete: true, missing: [], partial: [], notes: [] },
  metrics: {
    revenue: { value: 12000, unit: "cent", definition: "销售收入", complete: true },
  },
} satisfies RetailWorkspace;

function workspaceRequest(body: unknown = {}, origin: string | null = "http://localhost") {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (origin !== null) headers.origin = origin;
  return new Request("http://localhost/api/bff/workspace", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  requireSession.mockResolvedValue(testSession);
  createUserClient.mockReturnValue({ bff: { execute: bffExecute } });
  bffExecute.mockResolvedValue(workspace);
});

describe("workspace BFF", () => {
  it("calls only getRetailWorkspace with the default filters", async () => {
    const response = await executeWorkspace(workspaceRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: workspace });
    expect(requireSession).toHaveBeenCalledTimes(1);
    expect(createUserClient).toHaveBeenCalledWith(testSession);
    expect(bffExecute).toHaveBeenCalledWith({
      scriptName: "getRetailWorkspace",
      params: {
        period: "2026-10",
        comparePeriod: "2026-09",
        view: "company",
        section: "overview",
      },
    });
  });

  it("forwards valid non-default periods to the workspace BFF", async () => {
    const input = {
      period: "2026-08",
      comparePeriod: "2026-07",
      view: "company",
      section: "overview",
    };

    const response = await executeWorkspace(workspaceRequest(input));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: workspace });
    expect(bffExecute).toHaveBeenCalledWith({
      scriptName: "getRetailWorkspace",
      params: input,
    });
  });

  it.each([
    null,
    {},
    { ...workspace, filters: { period: "2026-10" } },
    { ...workspace, coverage: { complete: true } },
    { ...workspace, metrics: null },
    {
      ...workspace,
      metrics: { revenue: { ...workspace.metrics.revenue, value: "12000" } },
    },
  ])("rejects malformed BFF success payloads: %j", async (upstream) => {
    bffExecute.mockResolvedValueOnce(upstream);

    const response = await executeWorkspace(workspaceRequest());

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: { code: "INVALID_UPSTREAM_RESPONSE", message: "Invalid data structure returned by Lovrabet" },
    });
  });

  it.each([
    { period: "2026-13" },
    { period: "2026-00" },
    { period: "2026-1" },
    { period: "202610" },
    { period: "2026-10-01" },
    { comparePeriod: "2026-13" },
    { comparePeriod: "09-2026" },
    { view: "store" },
    { section: "detail" },
    { unknown: true },
    { scriptName: "anotherBff" },
  ])("rejects invalid filters and unknown fields before calling the SDK: %j", async (body) => {
    const response = await executeWorkspace(workspaceRequest(body));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: { code: "INVALID_REQUEST", message: "Invalid request parameters" },
    });
    expect(createUserClient).not.toHaveBeenCalled();
    expect(bffExecute).not.toHaveBeenCalled();
  });
});

describe("workspace BFF request boundaries", () => {
  it.each([null, "https://attacker.example"])("rejects missing or cross-origin requests: %s", async (origin) => {
    const response = await executeWorkspace(workspaceRequest({}, origin));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: { code: "CSRF_REJECTED", message: "Invalid request origin" },
    });
    expect(requireSession).not.toHaveBeenCalled();
    expect(createUserClient).not.toHaveBeenCalled();
    expect(bffExecute).not.toHaveBeenCalled();
  });

  it("returns 401 and clears the session when unauthenticated", async () => {
    requireSession.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Please sign in first"));

    const response = await executeWorkspace(workspaceRequest());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: { code: "UNAUTHENTICATED", message: "Please sign in first" },
    });
    expect(response.cookies.get("lrb_session")).toMatchObject({ value: "", maxAge: 0 });
    expect(createUserClient).not.toHaveBeenCalled();
    expect(bffExecute).not.toHaveBeenCalled();
  });

  it("preserves an SDK 403 through the shared error mapping", async () => {
    bffExecute.mockRejectedValue(new LovrabetError("denied", { status: 403 }));

    const response = await executeWorkspace(workspaceRequest());

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: { code: "LOVRABET_FORBIDDEN", message: "The current Lovrabet user has no permission for this resource" },
    });
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(createUserClient).toHaveBeenCalledWith(testSession);
  });
});
