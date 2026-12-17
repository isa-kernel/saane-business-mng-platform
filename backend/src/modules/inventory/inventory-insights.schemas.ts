import { z } from "zod";

export const inventoryInsightsQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export const branchReorderLevelSchema = z.object({
  reorderLevel: z.coerce.number().finite().min(0).max(99999999999.999),
});
export const movementReportQuerySchema = z.object({
  productId: z.string().uuid().optional(),
  movementType: z.string().trim().max(40).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).refine(v => !v.from || !v.to || new Date(v.from) <= new Date(v.to), {
  message: "'from' must be earlier than or equal to 'to'.",
  path: ["to"],
});
