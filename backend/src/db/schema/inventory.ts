import { sql } from "drizzle-orm";
import {
  pgTable, uuid, varchar, text, boolean, numeric, timestamp,
  uniqueIndex, index, foreignKey, check,
} from "drizzle-orm/pg-core";
import { organizations, branches } from "./organizations";
import { users } from "./users";

export const inventoryCategories = pgTable("inventory_categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  name: varchar("name", { length: 120 }).notNull(),
  description: text("description"),
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("inventory_categories_org_name_unique").on(table.organizationId, table.name),
  uniqueIndex("inventory_categories_org_id_unique").on(table.organizationId, table.id),
  index("inventory_categories_org_active_idx").on(table.organizationId, table.isActive),
]);

export const inventoryUnits = pgTable("inventory_units", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  name: varchar("name", { length: 80 }).notNull(),
  abbreviation: varchar("abbreviation", { length: 20 }).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("inventory_units_org_abbreviation_unique").on(table.organizationId, table.abbreviation),
  uniqueIndex("inventory_units_org_id_unique").on(table.organizationId, table.id),
]);

export const inventoryProducts = pgTable("inventory_products", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  categoryId: uuid("category_id"),
  unitId: uuid("unit_id").notNull(),
  sku: varchar("sku", { length: 80 }).notNull(),
  barcode: varchar("barcode", { length: 120 }),
  name: varchar("name", { length: 180 }).notNull(),
  description: text("description"),
  costPrice: numeric("cost_price", { precision: 14, scale: 2 }).default("0").notNull(),
  sellingPrice: numeric("selling_price", { precision: 14, scale: 2 }).default("0").notNull(),
  reorderLevel: numeric("reorder_level", { precision: 14, scale: 3 }).default("0").notNull(),
  trackInventory: boolean("track_inventory").default(true).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("inventory_products_org_sku_unique").on(table.organizationId, table.sku),
  uniqueIndex("inventory_products_org_id_unique").on(table.organizationId, table.id),
  uniqueIndex("inventory_products_org_barcode_unique").on(table.organizationId, table.barcode).where(sql`${table.barcode} is not null`),
  foreignKey({
    columns: [table.organizationId, table.categoryId],
    foreignColumns: [inventoryCategories.organizationId, inventoryCategories.id],
    name: "inventory_products_category_org_fk",
  }).onDelete("restrict"),
  foreignKey({
    columns: [table.organizationId, table.unitId],
    foreignColumns: [inventoryUnits.organizationId, inventoryUnits.id],
    name: "inventory_products_unit_org_fk",
  }).onDelete("restrict"),
  check("inventory_products_cost_nonnegative", sql`${table.costPrice} >= 0`),
  check("inventory_products_selling_nonnegative", sql`${table.sellingPrice} >= 0`),
  check("inventory_products_reorder_nonnegative", sql`${table.reorderLevel} >= 0`),
  index("inventory_products_org_active_name_idx").on(table.organizationId, table.isActive, table.name),
]);

export const inventoryStockBalances = pgTable("inventory_stock_balances", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  branchId: uuid("branch_id").notNull(),
  productId: uuid("product_id").notNull(),
  quantityOnHand: numeric("quantity_on_hand", { precision: 14, scale: 3 }).default("0").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("inventory_stock_balances_org_branch_product_unique").on(table.organizationId, table.branchId, table.productId),
  foreignKey({
    columns: [table.organizationId, table.branchId],
    foreignColumns: [branches.organizationId, branches.id],
    name: "inventory_stock_balances_branch_org_fk",
  }).onDelete("restrict"),
  foreignKey({
    columns: [table.organizationId, table.productId],
    foreignColumns: [inventoryProducts.organizationId, inventoryProducts.id],
    name: "inventory_stock_balances_product_org_fk",
  }).onDelete("restrict"),
  check("inventory_stock_balances_quantity_nonnegative", sql`${table.quantityOnHand} >= 0`),
  index("inventory_stock_balances_org_branch_idx").on(table.organizationId, table.branchId),
]);

export const inventoryStockMovements = pgTable("inventory_stock_movements", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  branchId: uuid("branch_id").notNull(),
  productId: uuid("product_id").notNull(),
  movementType: varchar("movement_type", { length: 40 }).notNull(),
  quantityChange: numeric("quantity_change", { precision: 14, scale: 3 }).notNull(),
  quantityBefore: numeric("quantity_before", { precision: 14, scale: 3 }).notNull(),
  quantityAfter: numeric("quantity_after", { precision: 14, scale: 3 }).notNull(),
  reason: varchar("reason", { length: 500 }).notNull(),
  referenceType: varchar("reference_type", { length: 50 }),
  referenceId: varchar("reference_id", { length: 120 }),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    columns: [table.organizationId, table.branchId],
    foreignColumns: [branches.organizationId, branches.id],
    name: "inventory_stock_movements_branch_org_fk",
  }).onDelete("restrict"),
  foreignKey({
    columns: [table.organizationId, table.productId],
    foreignColumns: [inventoryProducts.organizationId, inventoryProducts.id],
    name: "inventory_stock_movements_product_org_fk",
  }).onDelete("restrict"),
  check("inventory_stock_movements_change_nonzero", sql`${table.quantityChange} <> 0`),
  check("inventory_stock_movements_after_nonnegative", sql`${table.quantityAfter} >= 0`),
  index("inventory_stock_movements_org_branch_created_idx").on(table.organizationId, table.branchId, table.createdAt),
  index("inventory_stock_movements_org_product_created_idx").on(table.organizationId, table.productId, table.createdAt),
]);
