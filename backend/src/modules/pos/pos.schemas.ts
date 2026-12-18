import { z } from "zod";

const uuid = z.string().uuid();
const money = z.number().finite().min(0).max(999999999);
const quantity = z.number().finite().positive().max(999999999);

export const openRegisterSchema = z.object({
  openingFloat: money,
  openingNote: z.string().trim().max(500).optional(),
});
export const closeRegisterSchema = z.object({
  countedCash: money,
  closingNote: z.string().trim().max(500).optional(),
});
export const cashMovementSchema = z.object({
  movementType: z.enum(["cash_in", "cash_out"]),
  amount: z.number().finite().positive().max(999999999),
  reason: z.string().trim().min(2).max(500),
});
export const productSearchSchema = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const checkoutSchema = z.object({
  registerSessionId: uuid,
  customerName: z.string().trim().max(180).optional(),
  customerPhone: z.string().trim().max(40).optional(),
  customerEmail: z.string().trim().email().max(255).optional(),
  notes: z.string().trim().max(1000).optional(),
  items: z.array(z.object({
    productId: uuid,
    quantity,
    discountAmount: money.default(0),
  })).min(1).max(100),
  payments: z.array(z.object({
    method: z.enum(["cash", "mpesa", "card", "other"]),
    amount: z.number().finite().positive().max(999999999),
    reference: z.string().trim().max(160).optional(),
  })).min(1).max(5),
});
export const saleListSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["completed", "partially_returned", "returned", "voided"]).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export const voidSaleSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});
export const returnSaleSchema = z.object({
  registerSessionId: uuid,
  reason: z.string().trim().min(3).max(500),
  refundMethod: z.enum(["cash", "mpesa", "card", "other"]),
  refundReference: z.string().trim().max(160).optional(),
  items: z.array(z.object({
    saleLineId: uuid,
    quantity,
    restock: z.boolean().default(true),
  })).min(1).max(100),
});

export const reportFilterSchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
}).refine((v) => !v.from || !v.to || new Date(v.from) <= new Date(v.to), {
  message: "The from date must be earlier than or equal to the to date.",
});
export const returnListSchema = reportFilterSchema.extend({
  status: z.enum(["pending", "completed", "rejected"]).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export const registerSessionListSchema = reportFilterSchema.extend({
  status: z.enum(["open", "closed"]).optional(),
  cashierId: uuid.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const decideReturnSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(500).optional(),
  registerSessionId: uuid.optional(),
});
export const receiptSettingsSchema = z.object({
  displayName: z.string().trim().max(180).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email().max(255).nullable().optional(),
  website: z.string().trim().max(255).nullable().optional(),
  logoUrl: z.string().trim().url().max(1000).refine((v) => /^https?:\/\//i.test(v), "Logo URL must use HTTP or HTTPS.").nullable().optional(),
  footer: z.string().trim().max(2000).nullable().optional(),
  showTaxBreakdown: z.boolean().default(true),
});
