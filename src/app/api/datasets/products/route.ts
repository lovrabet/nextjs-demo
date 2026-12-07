// Product collection endpoint: GET paginated query (with filters), POST create; both access the dataset as the current user.
import type { FilterParams } from "@lovrabet/sdk";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  assertSameOrigin,
  HttpError,
  parseJson,
  parseUpstream,
  toErrorResponse,
} from "@/lib/http";
import { createUserClient } from "@/lib/lovrabet/client";
import { productCreateSchema, productRecordSchema, productSelect } from "@/lib/lovrabet/products";
import type { Product } from "@/lib/lovrabet/catalog";
import { requireSession } from "@/lib/session.server";

export const runtime = "nodejs";

// Query param validation: page/pageSize are capped and filter values are limited to enums.
const paginationSchema = z.object({
  currentPage: z.string().regex(/^[1-9]\d*$/)
    .refine((value) => Number(value) <= 100000)
    .default("1")
    .transform(Number),
  pageSize: z.string().regex(/^[1-9]\d*$/)
    .refine((value) => Number(value) <= 100)
    .default("20")
    .transform(Number),
  q: z.string().trim().max(100).optional(),
  category: z.enum(["aroma", "care", "gift", "accessory"]).optional(),
  status: z.enum(["active", "trial", "discontinued"]).optional(),
});

const upstreamProductSchema = z.object({
  id: z.number().int().positive(),
  ...productCreateSchema.shape,
});
const upstreamListSchema = z.object({
  tableData: z.array(upstreamProductSchema),
  paging: z.object({
    currentPage: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
    totalCount: z.number().int().nonnegative().optional(),
  }).optional(),
});

export async function GET(request: Request) {
  try {
    const parsed = paginationSchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!parsed.success) {
      throw new HttpError(400, "INVALID_REQUEST", "Invalid request parameters");
    }

    // Build query conditions: keyword uses contains match; category/status use equality match.
    const where: Record<string, unknown> = {};
    if (parsed.data.q) where.name = { $contain: parsed.data.q };
    if (parsed.data.category) where.category = { $eq: parsed.data.category };
    if (parsed.data.status) where.status = { $eq: parsed.data.status };
    const listParams: FilterParams = {
      currentPage: parsed.data.currentPage,
      pageSize: parsed.data.pageSize,
      select: productSelect,
      orderBy: [{ id: "desc" }],
      ...(Object.keys(where).length ? { where } : {}),
    };
    const data = await createUserClient(await requireSession()).models.product.filter<Product>(listParams);
    const upstream = upstreamListSchema.safeParse(data);
    if (!upstream.success) {
      throw new HttpError(502, "INVALID_UPSTREAM_RESPONSE", "Invalid data structure returned by Lovrabet");
    }

    // Fill in paging info: fall back to request params when upstream omits it, and set totalCount to null when unknown.
    return NextResponse.json({
      data: {
        tableData: upstream.data.tableData,
        paging: {
          currentPage: upstream.data.paging?.currentPage ?? parsed.data.currentPage,
          pageSize: upstream.data.paging?.pageSize ?? parsed.data.pageSize,
          totalCount: upstream.data.paging?.totalCount ?? null,
        },
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, productCreateSchema);
    const data = await createUserClient(await requireSession()).models.product.create<Product>(input);
    return NextResponse.json({ data: parseUpstream(data, productRecordSchema) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
