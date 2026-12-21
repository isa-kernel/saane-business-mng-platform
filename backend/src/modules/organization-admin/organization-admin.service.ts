import { and, eq, inArray, isNull } from "drizzle-orm";

import { db } from "../../db/client";
import {
  auditLogs,
  branches,
  membershipBranches,
  membershipRoles,
  organizationMemberships,
  organizations,
  permissions,
  rolePermissions,
  roles,
  users,
} from "../../db/schema";
import type {
  assignRoleSchema,
  createBranchSchema,
  createRoleSchema,
  updateRoleSchema,
  updateBranchSchema,
  updateOrganizationSchema,
} from "./organization-admin.schemas";
import type { z } from "zod";

export class OrganizationAdminError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string
  ) {
    super(message);
    this.name = "OrganizationAdminError";
  }
}

export interface AdminRequestContext {
  userId: string;
  organizationId: string;
  ipAddress: string | null;
  userAgent: string | null;
}

type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
type CreateBranchInput = z.infer<typeof createBranchSchema>;
type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
type AssignRoleInput = z.infer<typeof assignRoleSchema>;
type CreateRoleInput = z.infer<typeof createRoleSchema>;
type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

async function writeAudit(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  context: AdminRequestContext,
  action: string,
  entityType: string,
  entityId: string,
  newValues: Record<string, unknown>,
  previousValues?: Record<string, unknown>
) {
  await tx.insert(auditLogs).values({
    organizationId: context.organizationId,
    userId: context.userId,
    action,
    entityType,
    entityId,
    previousValues: previousValues ?? null,
    newValues,
    metadata: { source: "organization_administration" },
    outcome: "success",
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

export async function updateOrganization(
  context: AdminRequestContext,
  input: UpdateOrganizationInput
) {
  const values = {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.legalName !== undefined ? { legalName: input.legalName || null } : {}),
    ...(input.email !== undefined ? { email: input.email || null } : {}),
    ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
    ...(input.website !== undefined ? { website: input.website || null } : {}),
    ...(input.defaultCurrency !== undefined ? { defaultCurrency: input.defaultCurrency.toUpperCase() } : {}),
    ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
  };

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(organizations)
      .where(eq(organizations.id, context.organizationId))
      .limit(1);

    if (!existing) {
      throw new OrganizationAdminError("Organization not found.", 404, "ORGANIZATION_NOT_FOUND");
    }

    const [updated] = await tx
      .update(organizations)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(organizations.id, context.organizationId))
      .returning();

    await writeAudit(tx, context, "organization.updated", "organization", updated.id, values, {
      name: existing.name,
      legalName: existing.legalName,
      email: existing.email,
      phone: existing.phone,
      website: existing.website,
      defaultCurrency: existing.defaultCurrency,
      timezone: existing.timezone,
    });

    return updated;
  });
}

export async function listOrganizationPermissions() {
  return db.select({ id: permissions.id, key: permissions.key, name: permissions.name, description: permissions.description, moduleId: permissions.moduleId })
    .from(permissions).orderBy(permissions.key);
}

export async function createOrganizationRole(context: AdminRequestContext, input: CreateRoleInput) {
  return db.transaction(async (tx) => {
    const permissionRows = await tx.select({ id: permissions.id }).from(permissions).where(inArray(permissions.id, input.permissionIds));
    if (permissionRows.length !== new Set(input.permissionIds).size) throw new OrganizationAdminError("One or more selected permissions are invalid.", 400, "INVALID_PERMISSIONS");
    const [role] = await tx.insert(roles).values({ organizationId: context.organizationId, name: input.name, description: input.description || null, isSystem: false, isActive: true }).returning();
    await tx.insert(rolePermissions).values(permissionRows.map((permission) => ({ organizationId: context.organizationId, roleId: role.id, permissionId: permission.id })));
    await writeAudit(tx, context, "role.created", "role", role.id, { name: role.name, permissionIds: input.permissionIds });
    return { ...role, permissionIds: input.permissionIds };
  }).catch((error) => {
    if (isUniqueViolation(error)) throw new OrganizationAdminError("A role with this name already exists.", 409, "ROLE_NAME_EXISTS");
    throw error;
  });
}

export async function updateOrganizationRole(context: AdminRequestContext, roleId: string, input: UpdateRoleInput) {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(roles).where(and(eq(roles.id, roleId), eq(roles.organizationId, context.organizationId))).limit(1);
    if (!existing) throw new OrganizationAdminError("Role not found.", 404, "ROLE_NOT_FOUND");
    if (existing.isSystem) throw new OrganizationAdminError("System roles cannot be edited.", 400, "SYSTEM_ROLE_READ_ONLY");
    if (input.permissionIds) {
      const permissionRows = await tx.select({ id: permissions.id }).from(permissions).where(inArray(permissions.id, input.permissionIds));
      if (permissionRows.length !== new Set(input.permissionIds).size) throw new OrganizationAdminError("One or more selected permissions are invalid.", 400, "INVALID_PERMISSIONS");
      await tx.delete(rolePermissions).where(and(eq(rolePermissions.organizationId, context.organizationId), eq(rolePermissions.roleId, roleId)));
      await tx.insert(rolePermissions).values(permissionRows.map((permission) => ({ organizationId: context.organizationId, roleId, permissionId: permission.id })));
    }
    const values = { ...(input.name !== undefined ? { name: input.name } : {}), ...(input.description !== undefined ? { description: input.description || null } : {}), updatedAt: new Date() };
    const [updated] = await tx.update(roles).set(values).where(and(eq(roles.id, roleId), eq(roles.organizationId, context.organizationId))).returning();
    await writeAudit(tx, context, "role.updated", "role", roleId, { ...values, ...(input.permissionIds ? { permissionIds: input.permissionIds } : {}) }, { name: existing.name, description: existing.description });
    return { ...updated, ...(input.permissionIds ? { permissionIds: input.permissionIds } : {}) };
  }).catch((error) => {
    if (isUniqueViolation(error)) throw new OrganizationAdminError("A role with this name already exists.", 409, "ROLE_NAME_EXISTS");
    throw error;
  });
}

export async function listBranches(organizationId: string) {
  return db
    .select()
    .from(branches)
    .where(eq(branches.organizationId, organizationId))
    .orderBy(branches.isHeadquarters, branches.name);
}

export async function createBranch(
  context: AdminRequestContext,
  input: CreateBranchInput
) {
  try {
    return await db.transaction(async (tx) => {
      const [branch] = await tx
        .insert(branches)
        .values({
          organizationId: context.organizationId,
          code: input.code.toUpperCase(),
          name: input.name,
          description: input.description || null,
          email: input.email || null,
          phone: input.phone || null,
          address: input.address || null,
          isHeadquarters: false,
          status: "active",
        })
        .returning();

      await writeAudit(tx, context, "branch.created", "branch", branch.id, {
        code: branch.code,
        name: branch.name,
      });

      return branch;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new OrganizationAdminError("A branch with this code already exists.", 409, "BRANCH_CODE_EXISTS");
    }
    throw error;
  }
}

export async function updateBranch(
  context: AdminRequestContext,
  branchId: string,
  input: UpdateBranchInput
) {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(branches)
        .where(and(eq(branches.id, branchId), eq(branches.organizationId, context.organizationId)))
        .limit(1);

      if (!existing) {
        throw new OrganizationAdminError("Branch not found.", 404, "BRANCH_NOT_FOUND");
      }

      const values = {
        ...(input.code !== undefined ? { code: input.code.toUpperCase() } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
        ...(input.address !== undefined ? { address: input.address || null } : {}),
      };

      const [updated] = await tx
        .update(branches)
        .set({ ...values, updatedAt: new Date() })
        .where(and(eq(branches.id, branchId), eq(branches.organizationId, context.organizationId)))
        .returning();

      await writeAudit(tx, context, "branch.updated", "branch", branchId, values, {
        code: existing.code,
        name: existing.name,
        description: existing.description,
        email: existing.email,
        phone: existing.phone,
        address: existing.address,
      });

      return updated;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new OrganizationAdminError("A branch with this code already exists.", 409, "BRANCH_CODE_EXISTS");
    }
    throw error;
  }
}

export async function deactivateBranch(context: AdminRequestContext, branchId: string) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(branches)
      .where(and(eq(branches.id, branchId), eq(branches.organizationId, context.organizationId)))
      .limit(1);

    if (!existing) {
      throw new OrganizationAdminError("Branch not found.", 404, "BRANCH_NOT_FOUND");
    }
    if (existing.isHeadquarters) {
      throw new OrganizationAdminError("The headquarters branch cannot be deactivated.", 400, "HEADQUARTERS_CANNOT_BE_DEACTIVATED");
    }
    if (existing.status === "inactive") return existing;

    const [updated] = await tx
      .update(branches)
      .set({ status: "inactive", updatedAt: new Date() })
      .where(and(eq(branches.id, branchId), eq(branches.organizationId, context.organizationId)))
      .returning();

    await writeAudit(tx, context, "branch.deactivated", "branch", branchId, { status: "inactive" }, { status: existing.status });
    return updated;
  });
}

export async function listMembers(organizationId: string) {
  const members = await db
    .select({
      membershipId: organizationMemberships.id,
      userId: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
      userStatus: users.status,
      membershipStatus: organizationMemberships.status,
      accessScope: organizationMemberships.accessScope,
      joinedAt: organizationMemberships.joinedAt,
      createdAt: organizationMemberships.createdAt,
    })
    .from(organizationMemberships)
    .innerJoin(users, eq(organizationMemberships.userId, users.id))
    .where(eq(organizationMemberships.organizationId, organizationId));

  if (members.length === 0) return [];

  const assignments = await db
    .select({
      membershipId: membershipRoles.membershipId,
      roleId: roles.id,
      roleName: roles.name,
      branchId: membershipRoles.branchId,
    })
    .from(membershipRoles)
    .innerJoin(roles, and(eq(membershipRoles.organizationId, roles.organizationId), eq(membershipRoles.roleId, roles.id)))
    .where(and(
      eq(membershipRoles.organizationId, organizationId),
      inArray(membershipRoles.membershipId, members.map((member) => member.membershipId))
    ));

  return members.map((member) => ({
    ...member,
    roles: assignments
      .filter((assignment) => assignment.membershipId === member.membershipId)
      .map(({ roleId, roleName, branchId }) => ({ roleId, roleName, branchId })),
  }));
}

export async function updateMemberStatus(
  context: AdminRequestContext,
  membershipId: string,
  status: "active" | "suspended"
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(organizationMemberships)
      .where(and(
        eq(organizationMemberships.id, membershipId),
        eq(organizationMemberships.organizationId, context.organizationId)
      ))
      .limit(1);

    if (!existing || existing.status === "removed") {
      throw new OrganizationAdminError("Active organization membership not found.", 404, "MEMBERSHIP_NOT_FOUND");
    }
    if (existing.userId === context.userId) {
      throw new OrganizationAdminError("You cannot change your own membership status here.", 400, "CANNOT_CHANGE_OWN_MEMBERSHIP");
    }

    const [updated] = await tx
      .update(organizationMemberships)
      .set({ status, updatedAt: new Date() })
      .where(and(
        eq(organizationMemberships.id, membershipId),
        eq(organizationMemberships.organizationId, context.organizationId)
      ))
      .returning();

    await writeAudit(tx, context, "membership.status_updated", "organization_membership", membershipId, { status }, { status: existing.status });
    return updated;
  });
}

export async function removeMember(context: AdminRequestContext, membershipId: string) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(organizationMemberships)
      .where(and(
        eq(organizationMemberships.id, membershipId),
        eq(organizationMemberships.organizationId, context.organizationId)
      ))
      .limit(1);

    if (!existing || existing.status === "removed") {
      throw new OrganizationAdminError("Active organization membership not found.", 404, "MEMBERSHIP_NOT_FOUND");
    }
    if (existing.userId === context.userId) {
      throw new OrganizationAdminError("You cannot remove your own membership.", 400, "CANNOT_REMOVE_OWN_MEMBERSHIP");
    }

    await tx.delete(membershipRoles).where(and(
      eq(membershipRoles.organizationId, context.organizationId),
      eq(membershipRoles.membershipId, membershipId)
    ));
    await tx.delete(membershipBranches).where(and(
      eq(membershipBranches.organizationId, context.organizationId),
      eq(membershipBranches.membershipId, membershipId)
    ));

    const [updated] = await tx
      .update(organizationMemberships)
      .set({ status: "removed", updatedAt: new Date() })
      .where(and(
        eq(organizationMemberships.id, membershipId),
        eq(organizationMemberships.organizationId, context.organizationId)
      ))
      .returning();

    await writeAudit(tx, context, "membership.removed", "organization_membership", membershipId, { status: "removed" }, { status: existing.status });
    return updated;
  });
}

export async function listOrganizationRoles(organizationId: string) {
  const roleRows = await db.select({ id: roles.id, name: roles.name, description: roles.description, isSystem: roles.isSystem, isActive: roles.isActive })
    .from(roles).where(eq(roles.organizationId, organizationId)).orderBy(roles.name);
  if (!roleRows.length) return [];
  const assignments = await db.select({ roleId: rolePermissions.roleId, permissionId: rolePermissions.permissionId })
    .from(rolePermissions).where(and(eq(rolePermissions.organizationId, organizationId), inArray(rolePermissions.roleId, roleRows.map((role) => role.id))));
  return roleRows.map((role) => ({ ...role, permissionIds: assignments.filter((item) => item.roleId === role.id).map((item) => item.permissionId) }));
}

export async function assignRoleToMember(
  context: AdminRequestContext,
  membershipId: string,
  input: AssignRoleInput
) {
  return db.transaction(async (tx) => {
    const [membership] = await tx
      .select({ id: organizationMemberships.id, status: organizationMemberships.status })
      .from(organizationMemberships)
      .where(and(
        eq(organizationMemberships.id, membershipId),
        eq(organizationMemberships.organizationId, context.organizationId)
      ))
      .limit(1);

    if (!membership || membership.status !== "active") {
      throw new OrganizationAdminError("An active organization membership is required.", 404, "MEMBERSHIP_NOT_FOUND");
    }

    const [role] = await tx
      .select({ id: roles.id, name: roles.name, isActive: roles.isActive })
      .from(roles)
      .where(and(eq(roles.id, input.roleId), eq(roles.organizationId, context.organizationId)))
      .limit(1);

    if (!role || !role.isActive) {
      throw new OrganizationAdminError("Active role not found in this organization.", 404, "ROLE_NOT_FOUND");
    }

    if (input.branchId) {
      const [branch] = await tx.select({ id: branches.id }).from(branches).where(and(eq(branches.id, input.branchId), eq(branches.organizationId, context.organizationId), eq(branches.status, "active"))).limit(1);
      if (!branch) throw new OrganizationAdminError("The selected branch is not active in this organization.", 400, "INVALID_BRANCH");
    }

    const [existing] = await tx
      .select({ roleId: membershipRoles.roleId })
      .from(membershipRoles)
      .where(and(
        eq(membershipRoles.organizationId, context.organizationId),
        eq(membershipRoles.membershipId, membershipId),
        eq(membershipRoles.roleId, input.roleId),
        input.branchId ? eq(membershipRoles.branchId, input.branchId) : isNull(membershipRoles.branchId)
      ))
      .limit(1);

    if (existing) throw new OrganizationAdminError("This role is already assigned to the member for the selected scope.", 409, "ROLE_ALREADY_ASSIGNED");

    await tx.insert(membershipRoles).values({
      organizationId: context.organizationId, membershipId, roleId: input.roleId,
      branchId: input.branchId ?? null, assignedBy: context.userId,
    });
    if (input.branchId) {
      await tx.insert(membershipBranches).values({
        organizationId: context.organizationId, membershipId, branchId: input.branchId,
      }).onConflictDoNothing();
      await tx.update(organizationMemberships).set({ accessScope: "assigned_branches", updatedAt: new Date() })
        .where(and(eq(organizationMemberships.id, membershipId), eq(organizationMemberships.organizationId, context.organizationId)));
    }

    await writeAudit(tx, context, "membership.role_assigned", "organization_membership", membershipId, {
      roleId: role.id,
      roleName: role.name,
      branchId: input.branchId ?? null,
    });

    return { membershipId, roleId: role.id, roleName: role.name, branchId: input.branchId ?? null };
  });
}

export async function removeRoleFromMember(
  context: AdminRequestContext,
  membershipId: string,
  roleId: string,
  branchId?: string
) {
  return db.transaction(async (tx) => {
    const [assignment] = await tx
      .select({ roleId: membershipRoles.roleId, roleName: roles.name, isSystem: roles.isSystem })
      .from(membershipRoles)
      .innerJoin(roles, and(eq(membershipRoles.organizationId, roles.organizationId), eq(membershipRoles.roleId, roles.id)))
      .where(and(
        eq(membershipRoles.organizationId, context.organizationId),
        eq(membershipRoles.membershipId, membershipId),
        eq(membershipRoles.roleId, roleId),
        branchId ? eq(membershipRoles.branchId, branchId) : isNull(membershipRoles.branchId)
      ))
      .limit(1);

    if (!assignment) {
      throw new OrganizationAdminError("Role assignment not found.", 404, "ROLE_ASSIGNMENT_NOT_FOUND");
    }

    if (!branchId && assignment.isSystem && assignment.roleName === "Organization Administrator") {
      const administratorAssignments = await tx
        .select({ membershipId: membershipRoles.membershipId })
        .from(membershipRoles)
        .innerJoin(roles, and(eq(membershipRoles.organizationId, roles.organizationId), eq(membershipRoles.roleId, roles.id)))
        .innerJoin(organizationMemberships, and(
          eq(membershipRoles.organizationId, organizationMemberships.organizationId),
          eq(membershipRoles.membershipId, organizationMemberships.id)
        ))
        .where(and(
          eq(membershipRoles.organizationId, context.organizationId),
          eq(membershipRoles.roleId, roleId),
          eq(organizationMemberships.status, "active"),
          isNull(membershipRoles.branchId)
        ));

      if (administratorAssignments.length <= 1) {
        throw new OrganizationAdminError("The organization must retain at least one active administrator.", 400, "LAST_ADMINISTRATOR_REQUIRED");
      }
    }

    await tx.delete(membershipRoles).where(and(
      eq(membershipRoles.organizationId, context.organizationId),
      eq(membershipRoles.membershipId, membershipId),
      eq(membershipRoles.roleId, roleId),
      branchId ? eq(membershipRoles.branchId, branchId) : isNull(membershipRoles.branchId)
    ));

    await writeAudit(tx, context, "membership.role_removed", "organization_membership", membershipId, {
      roleId,
      roleName: assignment.roleName,
      branchId: branchId ?? null,
    });

    return { membershipId, roleId, branchId: branchId ?? null };
  });
}
