import { z } from "zod";

export const verifyEmailSchema = z.object({ token: z.string().min(40).max(200) });
export const resendVerificationSchema = z.object({ email: z.string().trim().email().max(255) });
export const requestPasswordResetSchema = z.object({ email: z.string().trim().email().max(255) });
export const resetPasswordSchema = z.object({
  token: z.string().min(40).max(200),
  newPassword: z.string().min(12).max(128),
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128),
}).refine((value) => value.currentPassword !== value.newPassword, {
  message: "New password must be different from the current password.",
  path: ["newPassword"],
});
