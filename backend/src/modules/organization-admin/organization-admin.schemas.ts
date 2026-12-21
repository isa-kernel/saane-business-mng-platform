import { z } from "zod";

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal(""));

export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  legalName: optionalText(255),
  email: z.string().trim().email().max(255).optional().or(z.literal("")),
  phone: optionalText(30),
  website: z.string().trim().url().max(255).optional().or(z.literal("")),
  defaultCurrency: z.string().trim().length(3).regex(/^[a-zA-Z]{3}$/).optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
}).refine((value) => Object.keys(value).length > 0, {
  message: "Provide at least one organization field to update.",
});

export const createBranchSchema = z.object({
  code: z.string().trim().min(2).max(50).regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().trim().min(2).max(150),
  description: optionalText(2000),
  email: z.string().trim().email().max(255).optional().or(z.literal("")),
  phone: optionalText(30),
  address: optionalText(2000),
});

export const updateBranchSchema = z.object({
  code: z.string().trim().min(2).max(50).regex(/^[a-zA-Z0-9_-]+$/).optional(),
  name: z.string().trim().min(2).max(150).optional(),
  description: optionalText(2000),
  email: z.string().trim().email().max(255).optional().or(z.literal("")),
  phone: optionalText(30),
  address: optionalText(2000),
}).refine((value) => Object.keys(value).length > 0, {
  message: "Provide at least one branch field to update.",
});

export const membershipStatusSchema = z.object({
  status: z.enum(["active", "suspended"]),
});

export const assignRoleSchema = z.object({
  roleId: z.string().uuid(),
  branchId: z.string().uuid().optional(),
});

export const uuidParamSchema = z.string().uuid();


export const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: optionalText(1000),
  permissionIds: z.array(z.string().uuid()).min(1).max(300).refine((ids) => new Set(ids).size === ids.length, "Permission IDs must be unique."),
});
export const updateRoleSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: optionalText(1000),
  permissionIds: z.array(z.string().uuid()).min(1).max(300).refine((ids) => new Set(ids).size === ids.length, "Permission IDs must be unique.").optional(),
}).refine((value) => Object.keys(value).length > 0, { message: "Provide at least one role field to update." });
