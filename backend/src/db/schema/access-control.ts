import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  uniqueIndex,
  index,
  foreignKey,
  primaryKey,
} from "drizzle-orm/pg-core";

import { organizations, organizationMemberships, branches } from "./organizations";
import { users } from "./users";
import { modules } from "./modules";

export const permissions = pgTable(
  "permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    moduleId: uuid("module_id").references(() => modules.id, {
      onDelete: "restrict",
    }),

    key: varchar("key", { length: 150 }).notNull(),

    name: varchar("name", { length: 150 }).notNull(),

    description: text("description"),

    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("permissions_key_unique").on(table.key),
    index("permissions_module_idx").on(table.moduleId),
  ]
);

export const roles = pgTable(
  "roles",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, {
        onDelete: "restrict",
      }),

    name: varchar("name", { length: 100 }).notNull(),

    description: text("description"),

    isSystem: boolean("is_system").default(false).notNull(),

    isActive: boolean("is_active").default(true).notNull(),

    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    }).defaultNow().notNull(),

    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("roles_organization_name_unique").on(
      table.organizationId,
      table.name
    ),

    uniqueIndex("roles_organization_id_unique").on(
      table.organizationId,
      table.id
    ),

    index("roles_organization_idx").on(table.organizationId),
  ]
);

export const rolePermissions = pgTable(
  "role_permissions",
  {
    organizationId: uuid("organization_id").notNull(),

    roleId: uuid("role_id").notNull(),

    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id, {
        onDelete: "restrict",
      }),

    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.roleId,
        table.permissionId,
      ],
    }),

    foreignKey({
      columns: [table.organizationId, table.roleId],
      foreignColumns: [roles.organizationId, roles.id],
      name: "role_permissions_role_fk",
    }).onDelete("cascade"),

    index("role_permissions_organization_idx").on(
      table.organizationId
    ),
  ]
);

export const membershipRoles = pgTable(
  "membership_roles",
  {
    organizationId: uuid("organization_id").notNull(),

    membershipId: uuid("membership_id").notNull(),

    roleId: uuid("role_id").notNull(),

    branchId: uuid("branch_id"),

    assignedBy: uuid("assigned_by").references(() => users.id, {
      onDelete: "set null",
    }),

    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId, table.membershipId],
      foreignColumns: [
        organizationMemberships.organizationId,
        organizationMemberships.id,
      ],
      name: "membership_roles_membership_fk",
    }).onDelete("cascade"),

    foreignKey({
      columns: [table.organizationId, table.roleId],
      foreignColumns: [roles.organizationId, roles.id],
      name: "membership_roles_role_fk",
    }).onDelete("cascade"),

    foreignKey({
      columns: [table.organizationId, table.branchId],
      foreignColumns: [branches.organizationId, branches.id],
      name: "membership_roles_branch_fk",
    }).onDelete("restrict"),

    uniqueIndex("membership_roles_assignment_unique").on(
      table.organizationId,
      table.membershipId,
      table.roleId,
      sql`coalesce(${table.branchId}, '00000000-0000-0000-0000-000000000000'::uuid)`
    ),

    index("membership_roles_membership_idx").on(
      table.organizationId,
      table.membershipId
    ),

    index("membership_roles_role_idx").on(
      table.organizationId,
      table.roleId
    ),
  ]
);

export const membershipBranches = pgTable(
  "membership_branches",
  {
    organizationId: uuid("organization_id").notNull(),

    membershipId: uuid("membership_id").notNull(),

    branchId: uuid("branch_id").notNull(),

    assignedAt: timestamp("assigned_at", {
      withTimezone: true,
      mode: "date",
    }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.organizationId,
        table.membershipId,
        table.branchId,
      ],
    }),

    foreignKey({
      columns: [table.organizationId, table.membershipId],
      foreignColumns: [
        organizationMemberships.organizationId,
        organizationMemberships.id,
      ],
      name: "membership_branches_membership_fk",
    }).onDelete("cascade"),

    foreignKey({
      columns: [table.organizationId, table.branchId],
      foreignColumns: [branches.organizationId, branches.id],
      name: "membership_branches_branch_fk",
    }).onDelete("cascade"),
  ]
);
