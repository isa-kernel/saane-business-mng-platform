import { sql } from "drizzle-orm";
import {
  pgTable, uuid, varchar, text, numeric, timestamp,
  uniqueIndex, index, foreignKey, check,
} from "drizzle-orm/pg-core";
import { organizations, branches } from "./organizations";
import { users } from "./users";
import { inventoryProducts } from "./inventory";

export const inventoryStocktakes = pgTable("inventory_stocktakes", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  branchId: uuid("branch_id").notNull(),
  stocktakeNumber: varchar("stocktake_number", { length: 60 }).notNull(),
  status: varchar("status", { length: 20 }).default("draft").notNull(),
  notes: text("notes"),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  postedBy: uuid("posted_by").references(() => users.id, { onDelete: "restrict" }),
  postedAt: timestamp("posted_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("inventory_stocktakes_org_number_unique").on(table.organizationId, table.stocktakeNumber),
  uniqueIndex("inventory_stocktakes_org_id_unique").on(table.organizationId, table.id),
  foreignKey({
    columns: [table.organizationId, table.branchId],
    foreignColumns: [branches.organizationId, branches.id],
    name: "inventory_stocktakes_branch_org_fk",
  }).onDelete("restrict"),
  check("inventory_stocktakes_status_check", sql`${table.status} in ('draft', 'posted')`),
  index("inventory_stocktakes_org_branch_created_idx").on(table.organizationId, table.branchId, table.createdAt),
  index("inventory_stocktakes_org_status_idx").on(table.organizationId, table.status),
]);

export const inventoryStocktakeLines = pgTable("inventory_stocktake_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  stocktakeId: uuid("stocktake_id").notNull(),
  productId: uuid("product_id").notNull(),
  systemQuantity: numeric("system_quantity", { precision: 14, scale: 3 }).notNull(),
  countedQuantity: numeric("counted_quantity", { precision: 14, scale: 3 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("inventory_stocktake_lines_org_stocktake_product_unique").on(table.organizationId, table.stocktakeId, table.productId),
  foreignKey({
    columns: [table.organizationId, table.stocktakeId],
    foreignColumns: [inventoryStocktakes.organizationId, inventoryStocktakes.id],
    name: "inventory_stocktake_lines_stocktake_org_fk",
  }).onDelete("restrict"),
  foreignKey({
    columns: [table.organizationId, table.productId],
    foreignColumns: [inventoryProducts.organizationId, inventoryProducts.id],
    name: "inventory_stocktake_lines_product_org_fk",
  }).onDelete("restrict"),
  check("inventory_stocktake_lines_system_quantity_nonnegative", sql`${table.systemQuantity} >= 0`),
  check("inventory_stocktake_lines_counted_quantity_nonnegative", sql`${table.countedQuantity} >= 0`),
  index("inventory_stocktake_lines_stocktake_idx").on(table.organizationId, table.stocktakeId),
]);
