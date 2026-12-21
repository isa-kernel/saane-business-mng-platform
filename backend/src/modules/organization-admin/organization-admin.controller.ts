import type { Request, Response } from "express";

import {
  assignRoleSchema,
  createBranchSchema,
  createRoleSchema,
  updateRoleSchema,
  membershipStatusSchema,
  updateBranchSchema,
  updateOrganizationSchema,
  uuidParamSchema,
} from "./organization-admin.schemas";
import {
  assignRoleToMember,
  createBranch,
  createOrganizationRole,
  listOrganizationPermissions,
  updateOrganizationRole,
  deactivateBranch,
  listBranches,
  listMembers,
  listOrganizationRoles,
  OrganizationAdminError,
  removeMember,
  removeRoleFromMember,
  updateBranch,
  updateMemberStatus,
  updateOrganization,
} from "./organization-admin.service";

function getContext(req: Request) {
  if (!req.auth?.userId || !req.organization?.id) return null;
  return {
    userId: req.auth.userId,
    organizationId: req.organization.id,
    ipAddress: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
  };
}

function sendError(res: Response, error: unknown): void {
  if (error instanceof OrganizationAdminError) {
    res.status(error.statusCode).json({
      success: false,
      error: { code: error.code, message: error.message },
    });
    return;
  }

  console.error("Organization administration failed:", error);
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected organization administration error occurred.",
    },
  });
}

function getUuidParam(req: Request, res: Response, key: string): string | null {
  const parsed = uuidParamSchema.safeParse(req.params[key]);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: `A valid ${key} is required.` },
    });
    return null;
  }
  return parsed.data;
}

export async function updateOrganizationHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) {
    res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication and organization context are required." } });
    return;
  }
  const parsed = updateOrganizationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid organization settings.", details: parsed.error.issues } });
    return;
  }
  try {
    const organization = await updateOrganization(context, parsed.data);
    res.status(200).json({ success: true, data: { organization } });
  } catch (error) { sendError(res, error); }
}

export async function listBranchesHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  try {
    const branches = await listBranches(context.organizationId);
    res.status(200).json({ success: true, data: { branches } });
  } catch (error) { sendError(res, error); }
}

export async function createBranchHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  const parsed = createBranchSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid branch details.", details: parsed.error.issues } }); return; }
  try {
    const branch = await createBranch(context, parsed.data);
    res.status(201).json({ success: true, data: { branch } });
  } catch (error) { sendError(res, error); }
}

export async function updateBranchHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  const branchId = getUuidParam(req, res, "branchId");
  if (!branchId) return;
  const parsed = updateBranchSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid branch details.", details: parsed.error.issues } }); return; }
  try {
    const branch = await updateBranch(context, branchId, parsed.data);
    res.status(200).json({ success: true, data: { branch } });
  } catch (error) { sendError(res, error); }
}

export async function deactivateBranchHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  const branchId = getUuidParam(req, res, "branchId");
  if (!branchId) return;
  try {
    const branch = await deactivateBranch(context, branchId);
    res.status(200).json({ success: true, data: { branch } });
  } catch (error) { sendError(res, error); }
}

export async function listMembersHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  try {
    const members = await listMembers(context.organizationId);
    res.status(200).json({ success: true, data: { members } });
  } catch (error) { sendError(res, error); }
}

export async function updateMemberStatusHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  const membershipId = getUuidParam(req, res, "membershipId");
  if (!membershipId) return;
  const parsed = membershipStatusSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Status must be active or suspended.", details: parsed.error.issues } }); return; }
  try {
    const membership = await updateMemberStatus(context, membershipId, parsed.data.status);
    res.status(200).json({ success: true, data: { membership } });
  } catch (error) { sendError(res, error); }
}

export async function removeMemberHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  const membershipId = getUuidParam(req, res, "membershipId");
  if (!membershipId) return;
  try {
    const membership = await removeMember(context, membershipId);
    res.status(200).json({ success: true, data: { membership } });
  } catch (error) { sendError(res, error); }
}

export async function listRolesHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  try {
    const roles = await listOrganizationRoles(context.organizationId);
    res.status(200).json({ success: true, data: { roles } });
  } catch (error) { sendError(res, error); }
}

export async function assignRoleHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  const membershipId = getUuidParam(req, res, "membershipId");
  if (!membershipId) return;
  const parsed = assignRoleSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "A valid role ID is required.", details: parsed.error.issues } }); return; }
  try {
    const assignment = await assignRoleToMember(context, membershipId, parsed.data);
    res.status(201).json({ success: true, data: { assignment } });
  } catch (error) { sendError(res, error); }
}

export async function removeRoleHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  const membershipId = getUuidParam(req, res, "membershipId");
  if (!membershipId) return;
  const roleId = getUuidParam(req, res, "roleId");
  if (!roleId) return;
  try {
    const rawBranchId = typeof req.query.branchId === "string" ? req.query.branchId : undefined;
    const branchId = rawBranchId ? uuidParamSchema.safeParse(rawBranchId) : null;
    if (rawBranchId && !branchId?.success) {
      res.status(400).json({ success: false, error: { code: "INVALID_ID", message: "A valid branchId is required." } });
      return;
    }
    const result = await removeRoleFromMember(context, membershipId, roleId, branchId?.success ? branchId.data : undefined);
    res.status(200).json({ success: true, data: result });
  } catch (error) { sendError(res, error); }
}


export async function listPermissionsHandler(_req: Request, res: Response): Promise<void> {
  try { const permissions = await listOrganizationPermissions(); res.status(200).json({ success: true, data: { permissions } }); }
  catch (error) { sendError(res, error); }
}
export async function createRoleHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  const parsed = createRoleSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide a role name and at least one valid permission.", details: parsed.error.issues } }); return; }
  try { const role = await createOrganizationRole(context, parsed.data); res.status(201).json({ success: true, data: { role } }); }
  catch (error) { sendError(res, error); }
}
export async function updateRoleHandler(req: Request, res: Response): Promise<void> {
  const context = getContext(req);
  if (!context) { res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } }); return; }
  const roleId = getUuidParam(req, res, "roleId"); if (!roleId) return;
  const parsed = updateRoleSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid role details.", details: parsed.error.issues } }); return; }
  try { const role = await updateOrganizationRole(context, roleId, parsed.data); res.status(200).json({ success: true, data: { role } }); }
  catch (error) { sendError(res, error); }
}
