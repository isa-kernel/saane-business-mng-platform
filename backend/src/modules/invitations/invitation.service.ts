import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { branches, membershipBranches, membershipRoles, organizationInvitations, organizationMemberships, organizations, roles, users, auditLogs } from "../../db/schema";
import { env } from "../../config/env";
import { sendInvitationEmail } from "./invitation-mailer";
import { InvitationError } from "./invitation.errors";
import type { AcceptInvitationInput, CreateInvitationInput } from "./invitation.schemas";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
function uniqueViolation(error: unknown): boolean { return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505"; }

export async function createOrganizationInvitation(context: { organizationId: string; userId: string; membershipId: string; ipAddress: string | null; userAgent: string | null }, input: CreateInvitationInput) {
  const [org] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, context.organizationId)).limit(1);
  const [role] = await db.select({ id: roles.id, name: roles.name }).from(roles).where(and(eq(roles.id, input.roleId), eq(roles.organizationId, context.organizationId), eq(roles.isActive, true))).limit(1);
  if (!org || !role) throw new InvitationError("The selected role is not available in this organization.", 400, "INVALID_ROLE");
  if (input.branchId) {
    const [branch] = await db.select({ id: branches.id }).from(branches).where(and(eq(branches.id, input.branchId), eq(branches.organizationId, context.organizationId), eq(branches.status, "active"))).limit(1);
    if (!branch) throw new InvitationError("The selected branch is not active in this organization.", 400, "INVALID_BRANCH");
  }
  const [existingUser] = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${input.email}`).limit(1);
  if (existingUser) {
    const [membership] = await db.select({ id: organizationMemberships.id, status: organizationMemberships.status }).from(organizationMemberships).where(and(eq(organizationMemberships.organizationId, context.organizationId), eq(organizationMemberships.userId, existingUser.id))).limit(1);
    if (membership && membership.status !== "removed") throw new InvitationError("This user already has a membership in the organization.", 409, "MEMBERSHIP_ALREADY_EXISTS");
  }
  const rawToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + env.INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);
  try {
    const [invitation] = await db.transaction(async (tx) => {
      await tx.update(organizationInvitations).set({ revokedAt: new Date() }).where(and(eq(organizationInvitations.organizationId, context.organizationId), eq(organizationInvitations.email, input.email), isNull(organizationInvitations.acceptedAt), isNull(organizationInvitations.revokedAt)));
      const created = await tx.insert(organizationInvitations).values({ organizationId: context.organizationId, email: input.email, tokenHash: hashToken(rawToken), invitedBy: context.userId, roleId: input.roleId, branchId: input.branchId ?? null, expiresAt }).returning();
      await tx.insert(auditLogs).values({ organizationId: context.organizationId, userId: context.userId, action: "invitation.created", entityType: "organization_invitation", entityId: created[0].id, newValues: { email: input.email, roleId: input.roleId, branchId: input.branchId ?? null, expiresAt: expiresAt.toISOString() }, ipAddress: context.ipAddress, userAgent: context.userAgent });
      return created;
    });
    try {
      await sendInvitationEmail({ to: input.email, organizationName: org.name, token: rawToken, expiresAt });
    } catch (error) {
      await db.update(organizationInvitations).set({ revokedAt: new Date() }).where(eq(organizationInvitations.id, invitation.id));
      if (error instanceof InvitationError) throw error;
      throw new InvitationError("The invitation could not be emailed. Check SMTP configuration and try again.", 502, "INVITATION_EMAIL_FAILED");
    }
    return { id: invitation.id, email: invitation.email, expiresAt };
  } catch (error) {
    if (uniqueViolation(error)) throw new InvitationError("An active invitation already exists for this email.", 409, "INVITATION_ALREADY_EXISTS");
    throw error;
  }
}

async function acceptInvitationCore(input: AcceptInvitationInput, userId?: string) {
  const tokenHash = hashToken(input.token);
  return db.transaction(async (tx) => {
    const [invitation] = await tx.select().from(organizationInvitations).where(and(eq(organizationInvitations.tokenHash, tokenHash), isNull(organizationInvitations.acceptedAt), isNull(organizationInvitations.revokedAt), gt(organizationInvitations.expiresAt, new Date()))).limit(1).for("update");
    if (!invitation) throw new InvitationError("This invitation is invalid, expired, revoked or already used.", 400, "INVITATION_INVALID");
    let userIdToUse = userId;
    const [existingUser] = await tx.select().from(users).where(sql`lower(${users.email}) = ${invitation.email}`).limit(1);
    if (userIdToUse) {
      if (!existingUser || existingUser.id !== userIdToUse) throw new InvitationError("The signed-in account does not match the invited email address.", 403, "INVITATION_EMAIL_MISMATCH");
    } else {
      if (existingUser) throw new InvitationError("An account already exists for this email. Sign in first, then accept the invitation.", 409, "ACCOUNT_ALREADY_EXISTS");
      const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
      const [createdUser] = await tx.insert(users).values({ firstName: input.firstName, lastName: input.lastName, email: invitation.email, passwordHash, status: "active", emailVerifiedAt: new Date(), isActive: true }).returning({ id: users.id });
      userIdToUse = createdUser.id;
    }
    if (!userIdToUse) throw new InvitationError("Unable to identify the invited account.", 500, "INVITATION_ACCOUNT_ERROR");
    const [existingMembership] = await tx.select().from(organizationMemberships).where(and(eq(organizationMemberships.organizationId, invitation.organizationId), eq(organizationMemberships.userId, userIdToUse))).limit(1);
    let membershipId: string;
    if (existingMembership) {
      if (existingMembership.status !== "removed") throw new InvitationError("This account already belongs to the organization.", 409, "MEMBERSHIP_ALREADY_EXISTS");
      const [updated] = await tx.update(organizationMemberships).set({ status: "active", invitedBy: invitation.invitedBy, joinedAt: new Date(), updatedAt: new Date(), accessScope: invitation.branchId ? "assigned_branches" : "organization" }).where(eq(organizationMemberships.id, existingMembership.id)).returning({ id: organizationMemberships.id });
      membershipId = updated.id;
    } else {
      const [created] = await tx.insert(organizationMemberships).values({ organizationId: invitation.organizationId, userId: userIdToUse, status: "active", accessScope: invitation.branchId ? "assigned_branches" : "organization", invitedBy: invitation.invitedBy, joinedAt: new Date() }).returning({ id: organizationMemberships.id });
      membershipId = created.id;
    }
    await tx.insert(membershipRoles).values({ organizationId: invitation.organizationId, membershipId, roleId: invitation.roleId, branchId: invitation.branchId, assignedBy: invitation.invitedBy }).onConflictDoNothing();
    if (invitation.branchId) await tx.insert(membershipBranches).values({ organizationId: invitation.organizationId, membershipId, branchId: invitation.branchId }).onConflictDoNothing();
    await tx.update(organizationInvitations).set({ acceptedAt: new Date() }).where(eq(organizationInvitations.id, invitation.id));
    await tx.insert(auditLogs).values({ organizationId: invitation.organizationId, userId: userIdToUse, action: "invitation.accepted", entityType: "organization_invitation", entityId: invitation.id, newValues: { membershipId }, metadata: { invitedBy: invitation.invitedBy } });
    return { userId: userIdToUse, membershipId, organizationId: invitation.organizationId, email: invitation.email };
  });
}
export function acceptNewUserInvitation(input: AcceptInvitationInput) { return acceptInvitationCore(input); }
export function acceptExistingUserInvitation(input: AcceptInvitationInput, userId: string) { return acceptInvitationCore(input, userId); }
