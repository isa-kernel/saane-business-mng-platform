
import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

import { organizations } from "./organizations";
import { users } from "./users";
import { organizationModuleStatusEnum } from "./enums";

export const modules = pgTable(
  "modules",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    key: varchar("key", { length: 100 }).notNull(),

    name: varchar("name", { length: 150 }).notNull(),

    description: text("description"),

    isCore: boolean("is_core").default(false).notNull(),

    isAvailable: boolean("is_available").default(true).notNull(),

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
    uniqueIndex("modules_key_unique").on(table.key),
  ]
);

export const organizationModules = pgTable(
  "organization_modules",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, {
        onDelete: "restrict",
      }),

    moduleId: uuid("module_id")
      .notNull()
      .references(() => modules.id, {
        onDelete: "restrict",
      }),

    status: organizationModuleStatusEnum("status")
      .default("disabled")
      .notNull(),

    activatedAt: timestamp("activated_at", {
      withTimezone: true,
      mode: "date",
    }),

    deactivatedAt: timestamp("deactivated_at", {
      withTimezone: true,
      mode: "date",
    }),

    activatedBy: uuid("activated_by").references(() => users.id, {
      onDelete: "set null",
    }),

    deactivatedBy: uuid("deactivated_by").references(() => users.id, {
      onDelete: "set null",
    }),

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
    uniqueIndex("organization_modules_unique").on(
      table.organizationId,
      table.moduleId
    ),

    index("organization_modules_status_idx").on(
      table.organizationId,
      table.status
    ),
  ]
);
