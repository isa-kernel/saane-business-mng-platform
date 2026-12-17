
import { and, eq, isNull, or } from "drizzle-orm";
import type { RequestHandler } from "express";
import { db } from "../db/client";
import {
  branches,
  membershipBranches,
  membershipRoles,
  permissions,
  rolePermissions,
  roles,
} from "../db/schema";

function getSingleParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export const requireInventoryBranchAccess: RequestHandler = async (req, res, next) => {
  const organizationId = req.organization?.id;
  const membershipId = req.organization?.membershipId;
  const branchId = getSingleParam(req.params.branchId);

  if (!organizationId || !membershipId || !branchId) {
    res.status(400).json({
      success: false,
      error: {
        code: "BRANCH_CONTEXT_REQUIRED",
        message: "A branch ID is required.",
      },
    });
    return;
  }

  try {
    const [branch] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(
        and(
          eq(branches.id, branchId),
          eq(branches.organizationId, organizationId),
          eq(branches.status, "active"),
        ),
      )
      .limit(1);

    if (!branch) {
      res.status(404).json({
        success: false,
        error: {
          code: "BRANCH_NOT_FOUND",
          message: "The active branch was not found in this organization.",
        },
      });
      return;
    }

    if (req.organization?.accessScope === "assigned_branches") {
      const [assignment] = await db
        .select({ branchId: membershipBranches.branchId })
        .from(membershipBranches)
        .where(
          and(
            eq(membershipBranches.organizationId, organizationId),
            eq(membershipBranches.membershipId, membershipId),
            eq(membershipBranches.branchId, branchId),
          ),
        )
        .limit(1);

      if (!assignment) {
        res.status(403).json({
          success: false,
          error: {
            code: "BRANCH_ACCESS_DENIED",
            message: "You do not have access to this branch.",
          },
        });
        return;
      }
    }

    next();
  } catch (error) {
    next(error);
  }
};

export function requireInventoryPermission(permissionKey: string): RequestHandler {
  return async (req, res, next) => {
    const organizationId = req.organization?.id;
    const membershipId = req.organization?.membershipId;

    if (!organizationId || !membershipId) {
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
      const branchId = getSingleParam(req.params.branchId);

      const [permission] = await db
        .select({ id: permissions.id })
        .from(permissions)
        .where(eq(permissions.key, permissionKey))
        .limit(1);

      if (!permission) {
        res.status(403).json({
          success: false,
          error: {
            code: "PERMISSION_NOT_CONFIGURED",
            message: "The required inventory permission is not configured.",
          },
        });
        return;
      }

      const filters = [
        eq(membershipRoles.organizationId, organizationId),
        eq(membershipRoles.membershipId, membershipId),
        eq(rolePermissions.permissionId, permission.id),
        eq(roles.isActive, true),
        branchId
          ? or(
            isNull(membershipRoles.branchId),
            eq(membershipRoles.branchId, branchId),
          )!
          : isNull(membershipRoles.branchId),
      ];

      const [assignment] = await db
        .select({ roleId: membershipRoles.roleId })
        .from(membershipRoles)
        .innerJoin(
          roles,
          and(
            eq(roles.organizationId, membershipRoles.organizationId),
            eq(roles.id, membershipRoles.roleId),
          ),
        )
        .innerJoin(
          rolePermissions,
          and(
            eq(rolePermissions.organizationId, membershipRoles.organizationId),
            eq(rolePermissions.roleId, membershipRoles.roleId),
          ),
        )
        .where(and(...filters))
        .limit(1);

      if (!assignment) {
        res.status(403).json({
          success: false,
          error: {
            code: "PERMISSION_DENIED",
            message: "You do not have permission to perform this inventory action.",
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
