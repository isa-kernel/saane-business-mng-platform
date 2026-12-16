import { and, eq } from "drizzle-orm";
import type { RequestHandler } from "express";

import { db } from "../db/client";
import { organizationMemberships, organizations } from "../db/schema";
import { organizationIdSchema } from "../modules/organizations/organization.schemas";

export const requireOrganizationContext: RequestHandler = async (req, res, next) => {
  const userId = req.auth?.userId;
  const organizationId = req.get("x-organization-id");

  if (!userId) {
    res.status(401).json({
      success: false,
      error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." },
    });
    return;
  }

  const parsedId = organizationIdSchema.safeParse(organizationId);
  if (!parsedId.success) {
    res.status(400).json({
      success: false,
      error: { code: "ORGANIZATION_CONTEXT_REQUIRED", message: "Provide a valid X-Organization-Id header." },
    });
    return;
  }

  try {
    const [membership] = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        countryCode: organizations.countryCode,
        defaultCurrency: organizations.defaultCurrency,
        membershipId: organizationMemberships.id,
        accessScope: organizationMemberships.accessScope,
      })
      .from(organizationMemberships)
      .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, parsedId.data),
          eq(organizationMemberships.status, "active"),
          eq(organizations.status, "active")
        )
      )
      .limit(1);

    if (!membership) {
      res.status(403).json({
        success: false,
        error: { code: "ORGANIZATION_ACCESS_DENIED", message: "You do not have active access to this organization." },
      });
      return;
    }

    req.organization = {
      id: membership.id,
      name: membership.name,
      slug: membership.slug,
      countryCode: membership.countryCode,
      defaultCurrency: membership.defaultCurrency,
      membershipId: membership.membershipId,
      accessScope: membership.accessScope,
    };

    next();
  } catch (error) {
    next(error);
  }
};
