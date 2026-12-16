import { z } from "zod";
export const createInvitationSchema = z.object({
  email: z.string().trim().email().max(255).transform((value) => value.toLowerCase()),
  roleId: z.string().uuid(),
  branchId: z.string().uuid().optional(),
});
export const acceptInvitationSchema = z.object({
  token: z.string().min(40).max(200),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  password: z.string().min(12).max(128),
});
export const invitationTokenSchema = z.string().min(40).max(200);
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
