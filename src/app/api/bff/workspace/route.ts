// Workspace BFF: calls the getRetailWorkspace backend function as the current user and validates the response structure.
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  assertSameOrigin,
  HttpError,
  parseJson,
  toErrorResponse,
} from "@/lib/http";
import type { RetailWorkspace } from "@/lib/lovrabet/catalog";
import { WORKSPACE_BFF } from "@/lib/lovrabet/catalog";
import { createUserClient } from "@/lib/lovrabet/client";
import { requireSession } from "@/lib/session.server";

export const runtime = "nodejs";

// Input constraints: period format is YYYY-MM, only the company view and overview section are accepted, unknown fields rejected.
const workspaceSchema = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).default("2026-10"),
  comparePeriod: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).default("2026-09"),
  view: z.literal("company").default("company"),
  section: z.literal("overview").default("overview"),
}).strict();

// Validate the upstream response structure.
const workspaceResponseSchema = z.object({
  filters: z.object({
    period: z.string(),
    comparePeriod: z.string(),
    view: z.string(),
  }),
  coverage: z.object({
    complete: z.boolean(),
    missing: z.array(z.string()),
    partial: z.array(z.string()),
    notes: z.array(z.string()),
  }),
  metrics: z.record(z.string(), z.object({
    value: z.number().nullable(),
    unit: z.string(),
    definition: z.string(),
    complete: z.boolean(),
  })),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, workspaceSchema);
    const data = await createUserClient(await requireSession()).bff.execute<RetailWorkspace>({
      scriptName: WORKSPACE_BFF,
      params: input,
    });
    // Validate upstream data; on a structure mismatch return 502 so dirty data never reaches the client.
    const upstream = workspaceResponseSchema.safeParse(data);
    if (!upstream.success) {
      throw new HttpError(502, "INVALID_UPSTREAM_RESPONSE", "Invalid data structure returned by Lovrabet");
    }
    return NextResponse.json({ data: upstream.data });
  } catch (error) {
    return toErrorResponse(error);
  }
}
