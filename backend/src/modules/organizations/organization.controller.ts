import type { Request, Response } from "express";

import {
  createOrganizationSchema,
  organizationIdSchema,
} from "./organization.schemas";
import {
  createOrganization,
  getCurrentOrganizationContext,
  listUserOrganizations,
  OrganizationServiceError,
  validateOrganizationMembership,
} from "./organization.service";

function getRequestContext(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
  };
}

function sendOrganizationError(res: Response, error: unknown): void {
  if (error instanceof OrganizationServiceError) {
    res.status(error.statusCode).json({
      success: false,
      error: { code: error.code, message: error.message },
    });
    return;
  }

  console.error("Organization operation failed:", error);
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected organization error occurred.",
    },
  });
}

export async function createOrganizationHandler(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.auth?.userId;
  if (!userId) {
    res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } });
    return;
  }

  const parsed = createOrganizationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Please check the organization details and selected modules.",
        details: parsed.error.issues,
      },
    });
    return;
  }

  try {
    const result = await createOrganization(userId, parsed.data, getRequestContext(req));
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    sendOrganizationError(res, error);
  }
}

export async function listOrganizationsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.auth?.userId;
  if (!userId) {
    res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } });
    return;
  }

  try {
    const organizations = await listUserOrganizations(userId);
    res.status(200).json({ success: true, data: { organizations } });
  } catch (error) {
    sendOrganizationError(res, error);
  }
}

export async function switchOrganizationHandler(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.auth?.userId;
  if (!userId) {
    res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } });
    return;
  }

  const parsedId = organizationIdSchema.safeParse(req.params.organizationId);
  if (!parsedId.success) {
    res.status(400).json({ success: false, error: { code: "INVALID_ORGANIZATION_ID", message: "A valid organization ID is required." } });
    return;
  }

  try {
    const organization = await validateOrganizationMembership(userId, parsedId.data);
    res.status(200).json({
      success: true,
      data: {
        message: "Organization access confirmed. Use this organization ID in the X-Organization-Id header for organization-scoped requests.",
        organization,
      },
    });
  } catch (error) {
    sendOrganizationError(res, error);
  }
}

export async function currentOrganizationHandler(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.auth?.userId;
  const organizationId = req.organization?.id;

  if (!userId || !organizationId) {
    res.status(400).json({ success: false, error: { code: "ORGANIZATION_CONTEXT_REQUIRED", message: "Select an organization before accessing this resource." } });
    return;
  }

  try {
    const organization = await getCurrentOrganizationContext(userId, organizationId);
    res.status(200).json({ success: true, data: { organization } });
  } catch (error) {
    sendOrganizationError(res, error);
  }
}
