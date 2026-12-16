import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  numeric,
  uniqueIndex,
  index,
  primaryKey,
} from "drizzle-orm/pg-core";

import { organizations } from "./organizations";
import { modules } from "./modules";
import {
  billingIntervalEnum,
  subscriptionStatusEnum,
} from "./enums";

export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    name: varchar("name", { length: 120 }).notNull(),

    key: varchar("key", { length: 80 }).notNull(),

    description: text("description"),

    price: numeric("price", {
      precision: 12,
      scale: 2,
    }).notNull(),

    currency: varchar("currency", { length: 3 }).notNull(),

    billingInterval: billingIntervalEnum("billing_interval")
      .notNull(),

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
    uniqueIndex("subscription_plans_key_unique").on(table.key),
  ]
);

export const planModules = pgTable(
  "plan_modules",
  {
    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id, {
        onDelete: "cascade",
      }),

    moduleId: uuid("module_id")
      .notNull()
      .references(() => modules.id, {
        onDelete: "restrict",
      }),

    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.planId, table.moduleId],
    }),
  ]
);

export const organizationSubscriptions = pgTable(
  "organization_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, {
        onDelete: "restrict",
      }),

    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id, {
        onDelete: "restrict",
      }),

    status: subscriptionStatusEnum("status")
      .default("trialing")
      .notNull(),

    startAt: timestamp("start_at", {
      withTimezone: true,
      mode: "date",
    }).defaultNow().notNull(),

    currentPeriodStart: timestamp("current_period_start", {
      withTimezone: true,
      mode: "date",
    }),

    currentPeriodEnd: timestamp("current_period_end", {
      withTimezone: true,
      mode: "date",
    }),

    trialEndsAt: timestamp("trial_ends_at", {
      withTimezone: true,
      mode: "date",
    }),

    canceledAt: timestamp("canceled_at", {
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
    index("organization_subscriptions_organization_idx").on(
      table.organizationId
    ),

    index("organization_subscriptions_status_idx").on(
      table.organizationId,
      table.status
    ),
    uniqueIndex("organization_one_current_subscription")
      .on(table.organizationId)
      .where(
        sql`${table.status} in ('trialing', 'active', 'past_due')`
      ),
  ]
);
