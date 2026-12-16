import { sql } from "drizzle-orm";
import { pgTable, uuid, varchar, timestamp, text, uniqueIndex, index, foreignKey } from "drizzle-orm/pg-core";
import { organizations, branches } from "./organizations";
import { users } from "./users";
import { roles } from "./access-control";

export const organizationInvitations = pgTable("organization_invitations", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  email: varchar("email", { length: 255 }).notNull(),
  tokenHash: varchar("token_hash", { length: 64 }).notNull(),
  invitedBy: uuid("invited_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  roleId: uuid("role_id").notNull(),
  branchId: uuid("branch_id"),
  expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: "date" }),
  revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("organization_invitations_token_hash_unique").on(table.tokenHash),
  uniqueIndex("organization_invitations_pending_email_unique").on(table.organizationId, table.email).where(sql`${table.acceptedAt} IS NULL AND ${table.revokedAt} IS NULL`),
  index("organization_invitations_organization_idx").on(table.organizationId, table.createdAt),
  index("organization_invitations_expiry_idx").on(table.expiresAt),
  foreignKey({ columns: [table.organizationId, table.roleId], foreignColumns: [roles.organizationId, roles.id], name: "organization_invitations_role_fk" }).onDelete("restrict"),
  foreignKey({ columns: [table.organizationId, table.branchId], foreignColumns: [branches.organizationId, branches.id], name: "organization_invitations_branch_fk" }).onDelete("restrict"),
]);
