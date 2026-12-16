import type { Request, Response } from "express";
import {
  changePassword, registerWithVerification, requestPasswordReset,
  resendVerification, resetPassword, verifyEmail, AuthSecurityError,
} from "./auth-security.service";
import {
  changePasswordSchema, requestPasswordResetSchema, resendVerificationSchema,
  resetPasswordSchema, verifyEmailSchema,
} from "./auth-security.schemas";

function fail(res: Response, error: unknown): void {
  if (error instanceof AuthSecurityError) {
    res.status(error.statusCode).json({ success: false, error: { code: error.code, message: error.message } });
    return;
  }
  console.error("Account security operation failed:", error);
  res.status(500).json({ success: false, error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred." } });
}
function invalid(res: Response): void {
  res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Please check the supplied details." } });
}

export async function registerUnverified(req: Request, res: Response): Promise<void> {
  const parsed = (await import("./auth.service.js")).registerSchema.safeParse(req.body);
  if (!parsed.success) { invalid(res); return; }
  try {
    await registerWithVerification(parsed.data);
    res.status(202).json({ success: true, data: { message: "If registration was successful, a verification email has been sent. Verify your email before signing in." } });
  } catch (error) { fail(res, error); }
}
export async function verifyEmailAddress(req: Request, res: Response): Promise<void> {
  const parsed = verifyEmailSchema.safeParse(req.body);
  if (!parsed.success) { invalid(res); return; }
  try { await verifyEmail(parsed.data.token); res.status(200).json({ success: true, data: { message: "Email address verified. You can now sign in." } }); }
  catch (error) { fail(res, error); }
}
export async function resendVerificationEmail(req: Request, res: Response): Promise<void> {
  const parsed = resendVerificationSchema.safeParse(req.body);
  if (!parsed.success) { invalid(res); return; }
  try {
    await resendVerification(parsed.data.email);
    res.status(202).json({ success: true, data: { message: "If the account requires verification, an email will be sent." } });
  } catch (error) { fail(res, error); }
}
export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const parsed = requestPasswordResetSchema.safeParse(req.body);
  if (!parsed.success) { invalid(res); return; }
  try {
    await requestPasswordReset(parsed.data.email);
    res.status(202).json({ success: true, data: { message: "If an eligible account exists, password reset instructions will be sent." } });
  } catch (error) { fail(res, error); }
}
export async function resetPasswordHandler(req: Request, res: Response): Promise<void> {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) { invalid(res); return; }
  try { await resetPassword(parsed.data.token, parsed.data.newPassword); res.status(200).json({ success: true, data: { message: "Password reset successfully. Please sign in again." } }); }
  catch (error) { fail(res, error); }
}
export async function changePasswordHandler(req: Request, res: Response): Promise<void> {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) { invalid(res); return; }
  if (!req.auth) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  try {
    await changePassword(req.auth.userId, req.auth.sessionId, parsed.data.currentPassword, parsed.data.newPassword);
    res.status(200).json({ success: true, data: { message: "Password changed. Other active sessions have been revoked." } });
  } catch (error) { fail(res, error); }
}
