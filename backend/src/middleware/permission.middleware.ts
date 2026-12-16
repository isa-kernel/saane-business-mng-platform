import { and, eq, inArray, isNull } from "drizzle-orm";
import type { RequestHandler } from "express";

import { db } from "../db/client";
import { membershipRoles, permissions, rolePermissions } from "../db/schema";

export function requirePermission(permissionKey: string): RequestHandler {
  return async (req, res, next) => {
    const membershipId = req.organization?.membershipId;
    const organizationId = req.organization?.id;

    if (!membershipId || !organizationId) {
      res.status(400).json({
        success: false,
        error: {
          code: "ORGANIZATION_CONTEXT_REQUIRED",
          message: "Organization context is required.",
        },
      });
      return;
    }

    try {
      const assignments = await db
        .select({ permissionKey: permissions.key })
        .from(membershipRoles)
        .innerJoin(
          rolePermissions,
          and(
            eq(rolePermissions.organizationId, membershipRoles.organizationId),
            eq(rolePermissions.roleId, membershipRoles.roleId)
          )
        )
        .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
        .where(
          and(
            eq(membershipRoles.organizationId, organizationId),
            eq(membershipRoles.membershipId, membershipId),
            isNull(membershipRoles.branchId),
            eq(permissions.key, permissionKey)
          )
        )
        .limit(1);

      if (assignments.length === 0) {
        res.status(403).json({
          success: false,
          error: {
            code: "PERMISSION_DENIED",
            message: "You do not have permission to perform this action.",
          },
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireAnyPermission(permissionKeys: string[]): RequestHandler {
  return async (req, res, next) => {
    const membershipId = req.organization?.membershipId;
    const organizationId = req.organization?.id;

    if (!membershipId || !organizationId) {
      res.status(400).json({
        success: false,
        error: {
          code: "ORGANIZATION_CONTEXT_REQUIRED",
          message: "Organization context is required.",
        },
      });
      return;
    }

    try {
      const assignments = await db
        .select({ permissionKey: permissions.key })
        .from(membershipRoles)
        .innerJoin(
          rolePermissions,
          and(
            eq(rolePermissions.organizationId, membershipRoles.organizationId),
            eq(rolePermissions.roleId, membershipRoles.roleId)
          )
        )
        .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
        .where(
          and(
            eq(membershipRoles.organizationId, organizationId),
            eq(membershipRoles.membershipId, membershipId),
            isNull(membershipRoles.branchId),
            inArray(permissions.key, permissionKeys)
          )
        )
        .limit(1);

      if (assignments.length === 0) {
        res.status(403).json({
          success: false,
          error: {
            code: "PERMISSION_DENIED",
            message: "You do not have permission to perform this action.",
          },
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
