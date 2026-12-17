import { z } from "zod";
const uuid = z.string().uuid();
const quantity = z.coerce.number().finite().gt(0).max(99999999999.999);
export const createTransferSchema = z.object({
  toBranchId: uuid,
  notes: z.string().trim().max(2000).optional(),
  items: z.array(z.object({ productId: uuid, quantity })).min(1).max(500)
    .refine((items) => new Set(items.map((x) => x.productId)).size === items.length, "A product can appear only once."),
});
export const transferListSchema = z.object({ status: z.enum(["draft", "submitted", "approved", "dispatched", "partially_received", "received", "cancelled"]).optional(), direction: z.enum(["outgoing", "incoming", "all"]).default("all"), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(25) });
export const receiveTransferSchema = z.object({ items: z.array(z.object({ lineId: uuid, quantityReceived: z.coerce.number().finite().min(0).max(99999999999.999), discrepancyReason: z.string().trim().max(500).optional() })).min(1).max(500) }).refine((x) => new Set(x.items.map((i) => i.lineId)).size === x.items.length, "A transfer line can appear only once per receipt.");
