import { z } from "zod";

const uuidSchema = z.string().uuid();
const countedQuantity = z.coerce.number().finite().min(0).max(99999999999.999);

export const createStocktakeSchema = z.object({
  notes: z.string().trim().max(2000).optional(),
  items: z.array(z.object({
    productId: uuidSchema,
    countedQuantity,
  })).min(1).max(500).refine(
    (items) => new Set(items.map((item) => item.productId)).size === items.length,
    "A product can appear only once in a stocktake."
  ),
});

export const updateStocktakeLineSchema = z.object({
  countedQuantity,
});

export const stocktakeListQuerySchema = z.object({
  status: z.enum(["draft", "posted"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
