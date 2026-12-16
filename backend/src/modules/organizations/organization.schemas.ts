import { z } from "zod";

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal(""));

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(200),
  legalName: optionalText(255),
  slug: z.string().trim().min(2).max(100).regex(/^[a-zA-Z0-9-]+$/).optional(),
  email: z.string().trim().email().max(255).optional().or(z.literal("")),
  phone: optionalText(30),
  website: z.string().trim().url().max(255).optional().or(z.literal("")),
  countryCode: z.string().trim().length(2).regex(/^[a-zA-Z]{2}$/),
  defaultCurrency: z.string().trim().length(3).regex(/^[a-zA-Z]{3}$/),
  timezone: z.string().trim().min(1).max(100).optional(),
  headquarters: z.object({
    name: z.string().trim().min(2).max(150).default("Head Office"),
    code: z.string().trim().min(2).max(50).default("HQ"),
    email: z.string().trim().email().max(255).optional().or(z.literal("")),
    phone: optionalText(30),
    address: optionalText(2000),
  }).default({ name: "Head Office", code: "HQ" }),
  modules: z.array(z.enum([
    "inventory",
    "pos",
    "finance",
    "crm",
    "procurement",
    "hr",
  ])).min(1).max(6),
}).superRefine((value, context) => {
  if (new Set(value.modules).size !== value.modules.length) {
    context.addIssue({
      code: "custom",
      path: ["modules"],
      message: "Select each module only once.",
    });
  }
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const organizationIdSchema = z.string().uuid();
