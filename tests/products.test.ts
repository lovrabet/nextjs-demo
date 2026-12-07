import { LovrabetError } from "@lovrabet/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  GET as listProducts,
  POST as createProduct,
} from "@/app/api/datasets/products/route";
import {
  DELETE as deleteProductRoute,
  GET as getProduct,
  PATCH as patchProduct,
} from "@/app/api/datasets/products/[id]/route";
import { HttpError } from "@/lib/http";

const {
  createUserClient,
  requireSession,
  filter,
  getOne,
  create,
  update,
  deleteProduct,
} = vi.hoisted(() => ({
  createUserClient: vi.fn(),
  requireSession: vi.fn(),
  filter: vi.fn(),
  getOne: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deleteProduct: vi.fn(),
}));

vi.mock("@/lib/session.server", () => ({ requireSession }));
vi.mock("@/lib/lovrabet/client", () => ({ createUserClient }));

const testSession = { accessKey: "ak-test-only-products", displayName: "测试用户" };
const productInput = {
  record_key: "SKU-001",
  demo_batch: "demo-batch",
  name: "测试商品",
  category: "aroma",
  unit: "瓶",
  case_pack_qty: 12,
  unit_cost_cent: 1000,
  list_price_cent: 1990,
  shelf_life_days: 365,
  status: "active",
  image_asset_id: 7,
};
const product = { id: 42, ...productInput };
const listResult = {
  tableData: [product],
  paging: { currentPage: 2, pageSize: 10, totalCount: 1 },
};
const productSelect = [
  "id",
  "record_key",
  "demo_batch",
  "name",
  "category",
  "unit",
  "case_pack_qty",
  "unit_cost_cent",
  "list_price_cent",
  "shelf_life_days",
  "status",
  "image_asset_id",
];

function collectionRequest(query = "") {
  return new Request(`http://localhost/api/datasets/products${query}`);
}

function writeRequest(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown,
  origin: string | null = "http://localhost",
) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (origin !== null) headers.origin = origin;
  return new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function detailContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

const collectionUrl = "http://localhost/api/datasets/products";
const detailUrl = "http://localhost/api/datasets/products/42";
const operations = [
  {
    name: "list",
    sdk: filter,
    invoke: () => listProducts(collectionRequest()),
  },
  {
    name: "detail",
    sdk: getOne,
    invoke: () => getProduct(new Request(detailUrl), detailContext("42")),
  },
  {
    name: "create",
    sdk: create,
    invoke: () => createProduct(writeRequest(collectionUrl, "POST", productInput)),
  },
  {
    name: "patch",
    sdk: update,
    invoke: () => patchProduct(
      writeRequest(detailUrl, "PATCH", { name: "更新商品" }),
      detailContext("42"),
    ),
  },
  {
    name: "delete",
    sdk: deleteProduct,
    invoke: () => deleteProductRoute(
      writeRequest(detailUrl, "DELETE"),
      detailContext("42"),
    ),
  },
];

beforeEach(() => {
  requireSession.mockResolvedValue(testSession);
  createUserClient.mockImplementation(() => ({
    models: {
      product: { filter, getOne, create, update, delete: deleteProduct },
    },
  }));
  filter.mockResolvedValue(listResult);
  getOne.mockResolvedValue(product);
  create.mockResolvedValue(product);
  update.mockResolvedValue(product);
  deleteProduct.mockResolvedValue(undefined);
});

describe("product list", () => {
  it("uses bounded pagination, the field allowlist, and descending id order", async () => {
    const response = await listProducts(collectionRequest("?currentPage=2&pageSize=10"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: listResult });
    expect(requireSession).toHaveBeenCalledTimes(1);
    expect(createUserClient).toHaveBeenCalledWith(testSession);
    expect(filter).toHaveBeenCalledWith({
      currentPage: 2,
      pageSize: 10,
      select: productSelect,
      orderBy: [{ id: "desc" }],
    });
  });

  it("includes the primary key in the selected field allowlist", async () => {
    await listProducts(collectionRequest());

    expect(filter).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.arrayContaining(["id"]),
    }));
  });

  it("defaults to the first page with twenty records", async () => {
    const response = await listProducts(collectionRequest());

    expect(response.status).toBe(200);
    expect(filter).toHaveBeenCalledWith({
      currentPage: 1,
      pageSize: 20,
      select: productSelect,
      orderBy: [{ id: "desc" }],
    });
  });

  it("creates a client for each request using that request's user identity", async () => {
    const otherSession = { accessKey: "ak-test-only-other", displayName: "另一位用户" };
    requireSession
      .mockResolvedValueOnce(testSession)
      .mockResolvedValueOnce(otherSession);

    await listProducts(collectionRequest());
    await listProducts(collectionRequest());

    expect(createUserClient).toHaveBeenCalledTimes(2);
    expect(createUserClient).toHaveBeenNthCalledWith(1, testSession);
    expect(createUserClient).toHaveBeenNthCalledWith(2, otherSession);
  });

  it.each([
    "currentPage=0",
    "currentPage=-1",
    "currentPage=1.5",
    "currentPage=abc",
    "currentPage=100001",
    "pageSize=0",
    "pageSize=-1",
    "pageSize=1.5",
    "pageSize=abc",
    "pageSize=101",
  ])("rejects invalid pagination before calling the SDK: %s", async (query) => {
    const response = await listProducts(collectionRequest(`?${query}`));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: { code: "INVALID_REQUEST", message: "Invalid request parameters" },
    });
    expect(filter).not.toHaveBeenCalled();
  });

  it.each([
    { tableData: [product] },
    { tableData: [product], paging: {} },
  ])("normalizes missing upstream paging with request fallbacks and an unknown total: %j", async (upstream) => {
    filter.mockResolvedValueOnce(upstream);

    const response = await listProducts(collectionRequest("?currentPage=3&pageSize=7"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: {
        tableData: [product],
        paging: { currentPage: 3, pageSize: 7, totalCount: null },
      },
    });
  });

  it.each([
    null,
    {},
    { tableData: "not-an-array" },
    { tableData: [{ ...product, name: null }] },
    { tableData: [], paging: { totalCount: "not-a-number" } },
  ])("rejects malformed upstream success payloads: %j", async (upstream) => {
    filter.mockResolvedValueOnce(upstream);

    const response = await listProducts(collectionRequest());

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: { code: "INVALID_UPSTREAM_RESPONSE", message: "Invalid data structure returned by Lovrabet" },
    });
  });
});

describe("product detail", () => {
  it("loads a product by its positive integer id", async () => {
    const response = await getProduct(new Request(detailUrl), detailContext("42"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: product });
    expect(getOne).toHaveBeenCalledWith(42);
    expect(createUserClient).toHaveBeenCalledWith(testSession);
  });

  it.each(["0", "-1", "1.5", "abc", "1e2", "9007199254740992"])(
    "rejects an invalid id before calling the SDK: %s",
    async (id) => {
      const response = await getProduct(
        new Request(`http://localhost/api/datasets/products/${id}`),
        detailContext(id),
      );

      expect(response.status).toBe(400);
      expect(getOne).not.toHaveBeenCalled();
    },
  );
});

describe("product writes", () => {
  it("creates a product from the strict input schema", async () => {
    const response = await createProduct(writeRequest(collectionUrl, "POST", productInput));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: product });
    expect(create).toHaveBeenCalledWith(productInput);
    expect(createUserClient).toHaveBeenCalledWith(testSession);
  });

  it.each([
    { ...productInput, id: 99 },
    { ...productInput, category: "other" },
    { ...productInput, case_pack_qty: 0 },
    { ...productInput, unit_cost_cent: -1 },
    { record_key: "SKU-001" },
  ])("rejects invalid create input without calling the SDK", async (body) => {
    const response = await createProduct(writeRequest(collectionUrl, "POST", body));

    expect(response.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("updates only the supplied product fields", async () => {
    const patch = { name: "更新商品", status: "trial", shelf_life_days: null };
    const updated = { ...product, ...patch };
    update.mockResolvedValue(updated);

    const response = await patchProduct(
      writeRequest(detailUrl, "PATCH", patch),
      detailContext("42"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: updated });
    expect(update).toHaveBeenCalledWith(42, patch);
  });

  it.each([
    {},
    { id: 99 },
    { name: "更新商品", unknown: true },
    { case_pack_qty: 0 },
  ])("rejects an empty or invalid patch without calling the SDK", async (body) => {
    const response = await patchProduct(
      writeRequest(detailUrl, "PATCH", body),
      detailContext("42"),
    );

    expect(response.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it.each(["0", "-1", "1.5", "abc", "1e2", "9007199254740992"])(
    "rejects an invalid PATCH id before calling the SDK: %s",
    async (id) => {
      const response = await patchProduct(
        writeRequest(`http://localhost/api/datasets/products/${id}`, "PATCH", { name: "更新商品" }),
        detailContext(id),
      );

      expect(response.status).toBe(400);
      expect(createUserClient).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    },
  );

  it("deletes a product by id", async () => {
    const response = await deleteProductRoute(
      writeRequest(detailUrl, "DELETE"),
      detailContext("42"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(deleteProduct).toHaveBeenCalledWith(42);
  });

  it.each(["0", "-1", "1.5", "abc", "1e2", "9007199254740992"])(
    "rejects an invalid DELETE id before calling the SDK: %s",
    async (id) => {
      const response = await deleteProductRoute(
        writeRequest(`http://localhost/api/datasets/products/${id}`, "DELETE"),
        detailContext(id),
      );

      expect(response.status).toBe(400);
      expect(createUserClient).not.toHaveBeenCalled();
      expect(deleteProduct).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["POST", collectionUrl, "POST", productInput],
    ["PATCH", detailUrl, "PATCH", { name: "更新商品" }],
    ["DELETE", detailUrl, "DELETE", undefined],
  ] as const)("%s rejects missing and cross-origin requests before authentication", async (
    _name,
    url,
    method,
    body,
  ) => {
    for (const origin of [null, "https://attacker.example"]) {
      const response = method === "POST"
        ? await createProduct(writeRequest(url, method, body, origin))
        : method === "PATCH"
          ? await patchProduct(writeRequest(url, method, body, origin), detailContext("42"))
          : await deleteProductRoute(writeRequest(url, method, body, origin), detailContext("42"));

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({
        error: { code: "CSRF_REJECTED", message: "Invalid request origin" },
      });
    }
    expect(requireSession).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(deleteProduct).not.toHaveBeenCalled();
  });
});

describe("malformed upstream product records", () => {
  const recordOperations = operations.filter(({ name }) => ["detail", "create", "patch"].includes(name));

  it.each(recordOperations)("$name rejects null without returning a successful record", async ({ sdk, invoke }) => {
    sdk.mockResolvedValueOnce(null);

    const response = await invoke();

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: { code: "INVALID_UPSTREAM_RESPONSE", message: "Invalid data format returned by Lovrabet" },
    });
  });

  it.each(recordOperations)("$name rejects missing or invalid required fields", async ({ sdk, invoke }) => {
    sdk.mockResolvedValueOnce({ id: 42, name: null });

    const response = await invoke();

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: { code: "INVALID_UPSTREAM_RESPONSE", message: "Invalid data format returned by Lovrabet" },
    });
  });
});

describe("product authentication and upstream errors", () => {
  it.each(operations)("$name returns 401 when no user session exists", async ({ sdk, invoke }) => {
    requireSession.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Please sign in first"));

    const response = await invoke();

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: { code: "UNAUTHENTICATED", message: "Please sign in first" },
    });
    expect(response.cookies.get("lrb_session")).toMatchObject({ value: "", maxAge: 0 });
    expect(createUserClient).not.toHaveBeenCalled();
    expect(sdk).not.toHaveBeenCalled();
  });

  it("clears the session when the product list SDK returns 401", async () => {
    filter.mockRejectedValueOnce(new LovrabetError("expired", { status: 401 }));

    const response = await listProducts(collectionRequest());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: { code: "LOVRABET_UNAUTHENTICATED", message: "Lovrabet User AK is invalid or expired" },
    });
    expect(response.cookies.get("lrb_session")).toMatchObject({ value: "", maxAge: 0 });
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it.each(operations)("$name preserves an SDK 403 without a privileged fallback", async ({
    sdk,
    invoke,
  }) => {
    sdk.mockRejectedValueOnce(new LovrabetError("denied", { status: 403 }));

    const response = await invoke();

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: { code: "LOVRABET_FORBIDDEN", message: "The current Lovrabet user has no permission for this resource" },
    });
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(createUserClient).toHaveBeenCalledTimes(1);
    expect(createUserClient).toHaveBeenCalledWith(testSession);
  });
});
