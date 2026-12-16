import { z } from "zod";

const moduleKeys = z.array(z.string().trim().min(1).max(100)).max(50)
  .refine((values) => new Set(values).size === values.length, "Module keys must be unique.");

export const uuidSchema = z.string().uuid();

export const organizationStatusSchema = z.object({
  status: z.enum(["active", "suspended", "archived"]),
  reason: z.string().trim().max(1000).optional(),
});

export const createPlanSchema = z.object({
  name: z.string().trim().min(2).max(120),
  key: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().max(2000).optional(),
  price: z.coerce.number().finite().min(0).max(9999999999.99),
  currency: z.string().trim().length(3).regex(/^[A-Za-z]{3}$/),
  billingInterval: z.enum(["monthly", "yearly"]),
  isActive: z.boolean().default(true),
  moduleKeys,
});

export const updatePlanSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  price: z.coerce.number().finite().min(0).max(9999999999.99).optional(),
  currency: z.string().trim().length(3).regex(/^[A-Za-z]{3}$/).optional(),
  billingInterval: z.enum(["monthly", "yearly"]).optional(),
  isActive: z.boolean().optional(),
  moduleKeys: moduleKeys.optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");

export const assignSubscriptionSchema = z.object({
  planId: uuidSchema,
  status: z.enum(["trialing", "active", "past_due", "canceled", "expired"]).default("trialing"),
  startAt: z.coerce.date().optional(),
  currentPeriodStart: z.coerce.date().nullable().optional(),
  currentPeriodEnd: z.coerce.date().nullable().optional(),
  trialEndsAt: z.coerce.date().nullable().optional(),
});

export const subscriptionStatusSchema = z.object({
  status: z.enum(["trialing", "active", "past_due", "canceled", "expired"]),
});
