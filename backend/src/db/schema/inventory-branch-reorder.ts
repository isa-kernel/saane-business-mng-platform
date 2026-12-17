import { sql } from "drizzle-orm";
import { pgTable, uuid, numeric, timestamp, uniqueIndex, index, foreignKey, check } from "drizzle-orm/pg-core";
import { organizations, branches } from "./organizations";
import { inventoryProducts } from "./inventory";

export const inventoryBranchReorderLevels = pgTable("inventory_branch_reorder_levels", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  branchId: uuid("branch_id").notNull(),
  productId: uuid("product_id").notNull(),
  reorderLevel: numeric("reorder_level", { precision: 14, scale: 3 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("inventory_branch_reorder_org_branch_product_unique").on(table.organizationId, table.branchId, table.productId),
  foreignKey({ columns: [table.organizationId, table.branchId], foreignColumns: [branches.organizationId, branches.id], name: "inventory_branch_reorder_branch_fk" }).onDelete("restrict"),
  foreignKey({ columns: [table.organizationId, table.productId], foreignColumns: [inventoryProducts.organizationId, inventoryProducts.id], name: "inventory_branch_reorder_product_fk" }).onDelete("restrict"),
  check("inventory_branch_reorder_level_nonnegative", sql`${table.reorderLevel} >= 0`),
  index("inventory_branch_reorder_org_branch_idx").on(table.organizationId, table.branchId),
]);
