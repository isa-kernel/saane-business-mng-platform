import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware";
import { requireOrganizationContext } from "../../middleware/organization.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import {
  assignRoleHandler,
  createBranchHandler,
  createRoleHandler,
  listPermissionsHandler,
  updateRoleHandler,
  deactivateBranchHandler,
  listBranchesHandler,
  listMembersHandler,
  listRolesHandler,
  removeMemberHandler,
  removeRoleHandler,
  updateBranchHandler,
  updateMemberStatusHandler,
  updateOrganizationHandler,
} from "./organization-admin.controller";

export const organizationAdminRouter = Router();

organizationAdminRouter.use(authenticate, requireOrganizationContext);

organizationAdminRouter.patch("/settings", requirePermission("organizations.update"), updateOrganizationHandler);

organizationAdminRouter.get("/branches", requirePermission("branches.read"), listBranchesHandler);
organizationAdminRouter.post("/branches", requirePermission("branches.manage"), createBranchHandler);
organizationAdminRouter.patch("/branches/:branchId", requirePermission("branches.manage"), updateBranchHandler);
organizationAdminRouter.post("/branches/:branchId/deactivate", requirePermission("branches.manage"), deactivateBranchHandler);

organizationAdminRouter.get("/members", requirePermission("members.read"), listMembersHandler);
organizationAdminRouter.patch("/members/:membershipId/status", requirePermission("members.manage"), updateMemberStatusHandler);
organizationAdminRouter.delete("/members/:membershipId", requirePermission("members.manage"), removeMemberHandler);

organizationAdminRouter.get("/roles", requirePermission("roles.read"), listRolesHandler);
organizationAdminRouter.get("/permissions", requirePermission("roles.read"), listPermissionsHandler);
organizationAdminRouter.post("/roles", requirePermission("roles.manage"), createRoleHandler);
organizationAdminRouter.patch("/roles/:roleId", requirePermission("roles.manage"), updateRoleHandler);
organizationAdminRouter.post("/members/:membershipId/roles", requirePermission("roles.manage"), assignRoleHandler);
organizationAdminRouter.delete("/members/:membershipId/roles/:roleId", requirePermission("roles.manage"), removeRoleHandler);
