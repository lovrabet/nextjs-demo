// Zod validation schemas for the product dataset, reused for create/read/update input and output.
import { z } from "zod";

// Writable product fields (excluding the auto-increment id).
const fields = {
  record_key: z.string().trim().min(1).max(128),
  demo_batch: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(200),
  category: z.enum(["aroma", "care", "gift", "accessory"]),
  unit: z.string().trim().min(1).max(32),
  case_pack_qty: z.number().int().positive(),
  unit_cost_cent: z.number().int().nonnegative(),
  list_price_cent: z.number().int().nonnegative(),
  shelf_life_days: z.number().int().positive().nullish(),
  status: z.enum(["active", "trial", "discontinued"]),
  image_asset_id: z.number().int().positive().nullish(),
};

// Create input: all fields required and no extra fields allowed.
export const productCreateSchema = z.object(fields).strict();
// Single-record output: writable fields plus id; extra platform fields are allowed through.
export const productRecordSchema = z.object({
  id: z.number().int().positive(),
  ...fields,
}).passthrough();
// Update input: all fields optional, but at least one field must be provided.
export const productPatchSchema = z.object(fields).partial().strict()
  .refine((value) => Object.keys(value).length > 0);
// Explicitly selected columns to avoid pulling unrelated fields.
export const productSelect = ["id", ...Object.keys(fields)];
