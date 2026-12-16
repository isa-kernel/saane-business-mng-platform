import type { Request, Response } from "express";
import { acceptInvitationSchema, createInvitationSchema } from "./invitation.schemas";
import { acceptExistingUserInvitation, acceptNewUserInvitation, createOrganizationInvitation } from "./invitation.service";
import { InvitationError } from "./invitation.errors";

function sendError(res: Response, error: unknown): void {
  if (error instanceof InvitationError) { res.status(error.statusCode).json({ success: false, error: { code: error.code, message: error.message } }); return; }
  console.error("Invitation operation failed:", error);
  res.status(500).json({ success: false, error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred." } });
}
export async function createInvitation(req: Request, res: Response): Promise<void> {
  const parsed = createInvitationSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide a valid email, role and optional branch." } }); return; }
  if (!req.auth || !req.organization) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  try {
    const result = await createOrganizationInvitation({ organizationId: req.organization.id, membershipId: req.organization.membershipId, userId: req.auth.userId, ipAddress: req.ip ?? null, userAgent: req.get("user-agent") ?? null }, parsed.data);
    res.status(201).json({ success: true, data: { invitation: result, message: "Invitation sent." } });
  } catch (error) { sendError(res, error); }
}
export async function acceptNewInvitation(req: Request, res: Response): Promise<void> {
  const parsed = acceptInvitationSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Check the invitation token and account details. Password must contain at least 12 characters." } }); return; }
  try { const result = await acceptNewUserInvitation(parsed.data); res.status(200).json({ success: true, data: { ...result, message: "Invitation accepted. You can now sign in." } }); }
  catch (error) { sendError(res, error); }
}
export async function acceptExistingInvitation(req: Request, res: Response): Promise<void> {
  const parsed = acceptInvitationSchema.safeParse({ ...req.body, firstName: req.body?.firstName ?? "Existing", lastName: req.body?.lastName ?? "User", password: req.body?.password ?? "placeholder-password-not-used" });
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide a valid invitation token." } }); return; }
  if (!req.auth) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Sign in before accepting this invitation." } }); return; }
  try { const result = await acceptExistingUserInvitation(parsed.data, req.auth.userId); res.status(200).json({ success: true, data: { ...result, message: "Invitation accepted." } }); }
  catch (error) { sendError(res, error); }
}
