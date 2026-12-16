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
} from "drizzle-orm/pg-core";

import {
  organizationStatusEnum,
  membershipStatusEnum,
  membershipAccessScopeEnum,
  branchStatusEnum,
} from "./enums";

import { users } from "./users";

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    name: varchar("name", { length: 200 }).notNull(),

    legalName: varchar("legal_name", { length: 255 }),

    slug: varchar("slug", { length: 100 }).notNull(),

    email: varchar("email", { length: 255 }),

    phone: varchar("phone", { length: 30 }),

    website: varchar("website", { length: 255 }),

    countryCode: varchar("country_code", { length: 2 }).notNull(),

    defaultCurrency: varchar("default_currency", {
      length: 3,
    }).notNull(),

    timezone: varchar("timezone", { length: 100 })
      .default("UTC")
      .notNull(),

    status: organizationStatusEnum("status")
      .default("active")
      .notNull(),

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
    uniqueIndex("organizations_slug_unique").on(table.slug),
    uniqueIndex("organizations_id_unique").on(table.id),
    index("organizations_status_idx").on(table.status),
  ]
);

export const organizationMemberships = pgTable(
  "organization_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, {
        onDelete: "restrict",
      }),

    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, {
        onDelete: "restrict",
      }),

    status: membershipStatusEnum("status")
      .default("invited")
      .notNull(),

    accessScope: membershipAccessScopeEnum("access_scope")
      .default("organization")
      .notNull(),

    invitedBy: uuid("invited_by").references(() => users.id, {
      onDelete: "set null",
    }),

    joinedAt: timestamp("joined_at", {
      withTimezone: true,
      mode: "date",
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
    uniqueIndex("memberships_organization_user_unique").on(
      table.organizationId,
      table.userId
    ),

    uniqueIndex("memberships_organization_id_unique").on(
      table.organizationId,
      table.id
    ),

    index("memberships_user_idx").on(table.userId),

    index("memberships_organization_status_idx").on(
      table.organizationId,
      table.status
    ),
  ]
);

export const branches = pgTable(
  "branches",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, {
        onDelete: "restrict",
      }),

    code: varchar("code", { length: 50 }).notNull(),

    name: varchar("name", { length: 150 }).notNull(),

    description: text("description"),

    email: varchar("email", { length: 255 }),

    phone: varchar("phone", { length: 30 }),

    address: text("address"),

    isHeadquarters: boolean("is_headquarters")
      .default(false)
      .notNull(),

    status: branchStatusEnum("status")
      .default("active")
      .notNull(),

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
    uniqueIndex("branches_organization_code_unique").on(
      table.organizationId,
      table.code
    ),

    uniqueIndex("branches_organization_id_unique").on(
      table.organizationId,
      table.id
    ),

    index("branches_organization_status_idx").on(
      table.organizationId,
      table.status
    ),
    uniqueIndex("branches_single_headquarters_per_org")
      .on(table.organizationId)
      .where(sql`${table.isHeadquarters} = true`),
  ]
);
