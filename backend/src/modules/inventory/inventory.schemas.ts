import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));
const money = z.coerce.number().finite().min(0).max(999999999999);
const quantity = z.coerce.number().finite().min(0).max(99999999999.999);
const positiveQuantity = z.coerce.number().finite().gt(0).max(99999999999.999);
export const uuidSchema = z.string().uuid();

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: optionalText(1000),
});
export const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: optionalText(1000),
  isActive: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0);

export const createUnitSchema = z.object({
  name: z.string().trim().min(1).max(80),
  abbreviation: z.string().trim().min(1).max(20),
});
export const updateUnitSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  abbreviation: z.string().trim().min(1).max(20).optional(),
  isActive: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0);

export const createProductSchema = z.object({
  sku: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9._/-]+$/),
  barcode: optionalText(120),
  name: z.string().trim().min(2).max(180),
  description: optionalText(3000),
  categoryId: uuidSchema.nullable().optional(),
  unitId: uuidSchema,
  costPrice: money.default(0),
  sellingPrice: money.default(0),
  reorderLevel: quantity.default(0),
  trackInventory: z.boolean().default(true),
});
export const updateProductSchema = z.object({
  sku: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9._/-]+$/).optional(),
  barcode: optionalText(120).nullable().optional(),
  name: z.string().trim().min(2).max(180).optional(),
  description: optionalText(3000),
  categoryId: uuidSchema.nullable().optional(),
  unitId: uuidSchema.optional(),
  costPrice: money.optional(),
  sellingPrice: money.optional(),
  reorderLevel: quantity.optional(),
  trackInventory: z.boolean().optional(),
  isActive: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0);

export const productListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  categoryId: uuidSchema.optional(),
  includeInactive: z.enum(["true", "false"]).default("false"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const stockAdjustmentSchema = z.object({
  direction: z.enum(["in", "out"]),
  quantity: positiveQuantity,
  reason: z.string().trim().min(3).max(500),
  referenceType: z.string().trim().max(50).optional(),
  referenceId: z.string().trim().max(120).optional(),
});
export const stockListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  lowStockOnly: z.enum(["true", "false"]).default("false"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export const movementListQuerySchema = z.object({
  productId: uuidSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
