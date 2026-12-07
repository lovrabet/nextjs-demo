import { afterEach, describe, expect, it, vi } from "vitest";
import {
  APP_CODE,
  PRODUCT_MODEL,
  WORKSPACE_BFF,
} from "@/lib/lovrabet/catalog";
import { createUserClient } from "@/lib/lovrabet/client";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@lovrabet/sdk", () => ({ createClient }));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Lovrabet catalog", () => {
  it("contains only the verified product model and workspace BFF identities", () => {
    expect(APP_CODE).toBe("app-93ad65ae");
    expect(PRODUCT_MODEL).toEqual({
      datasetCode: "42b39cf5f2d73c1280f999bb7fc84eb0",
      tableName: "dataset_22350625",
      name: "Product",
      alias: "product",
    });
    expect(WORKSPACE_BFF).toBe("getRetailWorkspace");
  });
});

describe("createUserClient", () => {
  it("creates an isolated client for each user without legacy authMode", () => {
    vi.stubEnv("LOVRABET_RUNTIME_DOMAIN", undefined);
    createClient.mockImplementation((config) => ({ config }));

    const first = createUserClient({ accessKey: "ak-user-a", displayName: "用户 A" });
    const second = createUserClient({ accessKey: "ak-user-b", displayName: "用户 B" });

    expect(first).not.toBe(second);
    expect(createClient).toHaveBeenCalledTimes(2);
    expect(createClient).toHaveBeenNthCalledWith(1, {
      appCode: "app-93ad65ae",
      runtimeDomain: "https://runtime.lovrabet.com/api/runtime",
      accessKey: "ak-user-a",
      requiresAuth: true,
      models: [PRODUCT_MODEL],
      options: { debug: false, retryCount: 0, timeout: 30000 },
    });
    expect(createClient).toHaveBeenNthCalledWith(2, {
      appCode: "app-93ad65ae",
      runtimeDomain: "https://runtime.lovrabet.com/api/runtime",
      accessKey: "ak-user-b",
      requiresAuth: true,
      models: [PRODUCT_MODEL],
      options: { debug: false, retryCount: 0, timeout: 30000 },
    });
    expect(createClient.mock.calls[0][0]).not.toHaveProperty("authMode");
    expect(createClient.mock.calls[1][0]).not.toHaveProperty("authMode");
  });

  it("passes an explicitly configured runtimeDomain to the SDK", () => {
    vi.stubEnv("LOVRABET_RUNTIME_DOMAIN", "https://runtime.example.com/custom-prefix");
    createClient.mockImplementation((config) => ({ config }));

    createUserClient({ accessKey: "ak-test-only", displayName: "测试用户" });

    expect(createClient).toHaveBeenCalledWith({
      appCode: "app-93ad65ae",
      runtimeDomain: "https://runtime.example.com/custom-prefix",
      accessKey: "ak-test-only",
      requiresAuth: true,
      models: [PRODUCT_MODEL],
      options: { debug: false, retryCount: 0, timeout: 30000 },
    });
  });
});
