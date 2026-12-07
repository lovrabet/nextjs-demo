// Growth quality BFF: calls the retailGrowthQuality backend function as the current user; read-only, no writes.
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  assertSameOrigin,
  parseJson,
  parseUpstream,
  toErrorResponse,
} from "@/lib/http";
import type { GrowthQuality } from "@/lib/lovrabet/catalog";
import { GROWTH_QUALITY_BFF } from "@/lib/lovrabet/catalog";
import { createUserClient } from "@/lib/lovrabet/client";
import { requireSession } from "@/lib/session.server";

export const runtime = "nodejs";

// Period must be YYYY-MM; currency is fixed to CNY; unknown fields are rejected to prevent calling other functions.
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const requestSchema = z.object({
  period: monthSchema.default("2026-10"),
  comparePeriod: monthSchema.default("2026-09"),
  currency: z.literal("CNY").default("CNY"),
}).strict();

// Metric shape (extra fields like asOf and ruleVersion are allowed through).
const metricSchema = z.object({
  value: z.number().nullable(),
  unit: z.string(),
  definition: z.string(),
  complete: z.boolean(),
}).passthrough();

const responseSchema = z.object({
  sceneCode: z.string(),
  scope: z.object({
    mode: z.string(),
    period: z.string(),
    comparePeriod: z.string(),
    currency: z.string(),
  }).passthrough(),
  coverage: z.object({
    complete: z.boolean(),
    missing: z.array(z.string()),
    partial: z.array(z.string()),
    notes: z.array(z.string()),
  }).passthrough(),
  metrics: z.record(z.string(), metricSchema),
}).passthrough();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, requestSchema);
    // Business params are passed to the backend function under businessParams.
    const data = await createUserClient(await requireSession()).bff.execute<GrowthQuality>({
      scriptName: GROWTH_QUALITY_BFF,
      params: {
        businessParams: {
          period: input.period,
          comparePeriod: input.comparePeriod,
          currency: input.currency,
        },
      },
    });
    return NextResponse.json({ data: parseUpstream(data, responseSchema) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
