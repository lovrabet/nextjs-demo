// Single product endpoint: GET detail, PATCH update, DELETE remove; write operations all enforce same-origin.
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  assertSameOrigin,
  HttpError,
  parseJson,
  parseUpstream,
  toErrorResponse,
} from "@/lib/http";
import type { Product } from "@/lib/lovrabet/catalog";
import { createUserClient } from "@/lib/lovrabet/client";
import { productPatchSchema, productRecordSchema } from "@/lib/lovrabet/products";
import { requireSession } from "@/lib/session.server";

export const runtime = "nodejs";

// Path param id: must be a positive integer within the safe integer range.
const idSchema = z.string().regex(/^[1-9]\d*$/)
  .refine((value) => Number.isSafeInteger(Number(value)))
  .transform(Number);

type RouteContext = { params: Promise<{ id: string }> };

async function parseProductId(params: RouteContext["params"]) {
  const { id } = await params;
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) {
    throw new HttpError(400, "INVALID_REQUEST", "Invalid request parameters");
  }
  return parsed.data;
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const id = await parseProductId(params);
    const data = await createUserClient(await requireSession()).models.product.getOne<Product>(id);
    return NextResponse.json({ data: parseUpstream(data, productRecordSchema) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    assertSameOrigin(request);
    const id = await parseProductId(params);
    const input = await parseJson(request, productPatchSchema);
    const data = await createUserClient(await requireSession()).models.product.update<Product>(id, input);
    return NextResponse.json({ data: parseUpstream(data, productRecordSchema) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  try {
    assertSameOrigin(request);
    const id = await parseProductId(params);
    await createUserClient(await requireSession()).models.product.delete(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
