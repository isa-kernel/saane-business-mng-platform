import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  jsonb,
  index,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";

import { users } from "./users";
import { organizations, branches } from "./organizations";
import { modules } from "./modules";
import { auditOutcomeEnum } from "./enums";

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    organizationId: uuid("organization_id").references(
      () => organizations.id,
      { onDelete: "restrict" }
    ),

    userId: uuid("user_id").references(() => users.id, {
      onDelete: "restrict",
    }),

    branchId: uuid("branch_id"),

    moduleId: uuid("module_id").references(() => modules.id, {
      onDelete: "restrict",
    }),

    action: varchar("action", { length: 150 }).notNull(),

    entityType: varchar("entity_type", { length: 150 }),

    entityId: varchar("entity_id", { length: 150 }),

    previousValues: jsonb("previous_values"),

    newValues: jsonb("new_values"),

    metadata: jsonb("metadata")
      .default({})
      .notNull(),

    requestId: varchar("request_id", { length: 150 }),

    outcome: auditOutcomeEnum("outcome")
      .default("success")
      .notNull(),

    ipAddress: varchar("ip_address", { length: 100 }),

    userAgent: text("user_agent"),

    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId, table.branchId],
      foreignColumns: [branches.organizationId, branches.id],
      name: "audit_logs_branch_fk",
    }).onDelete("restrict"),

    index("audit_logs_organization_date_idx").on(
      table.organizationId,
      table.createdAt
    ),

    index("audit_logs_user_date_idx").on(
      table.userId,
      table.createdAt
    ),

    index("audit_logs_entity_idx").on(
      table.entityType,
      table.entityId
    ),

    index("audit_logs_module_date_idx").on(
      table.moduleId,
      table.createdAt
    ),

    index("audit_logs_request_idx").on(table.requestId),

    check(
      "audit_logs_branch_requires_organization",
      sql`${table.branchId} is null or ${table.organizationId} is not null`
    ),
  ]
);
