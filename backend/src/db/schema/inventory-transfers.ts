import { sql } from "drizzle-orm";
import { pgTable, uuid, varchar, text, numeric, timestamp, uniqueIndex, index, foreignKey, check } from "drizzle-orm/pg-core";
import { organizations, branches } from "./organizations";
import { users } from "./users";
import { inventoryProducts } from "./inventory";

export const inventoryTransfers = pgTable("inventory_transfers", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  transferNumber: varchar("transfer_number", { length: 60 }).notNull(),
  fromBranchId: uuid("from_branch_id").notNull(),
  toBranchId: uuid("to_branch_id").notNull(),
  status: varchar("status", { length: 24 }).default("draft").notNull(),
  notes: text("notes"),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  submittedBy: uuid("submitted_by").references(() => users.id, { onDelete: "restrict" }),
  submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "date" }),
  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "restrict" }),
  approvedAt: timestamp("approved_at", { withTimezone: true, mode: "date" }),
  dispatchedBy: uuid("dispatched_by").references(() => users.id, { onDelete: "restrict" }),
  dispatchedAt: timestamp("dispatched_at", { withTimezone: true, mode: "date" }),
  receivedBy: uuid("received_by").references(() => users.id, { onDelete: "restrict" }),
  receivedAt: timestamp("received_at", { withTimezone: true, mode: "date" }),
  cancelledBy: uuid("cancelled_by").references(() => users.id, { onDelete: "restrict" }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("inventory_transfers_org_number_unique").on(t.organizationId, t.transferNumber),
  uniqueIndex("inventory_transfers_org_id_unique").on(t.organizationId, t.id),
  foreignKey({ columns: [t.organizationId, t.fromBranchId], foreignColumns: [branches.organizationId, branches.id], name: "inventory_transfers_from_branch_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.toBranchId], foreignColumns: [branches.organizationId, branches.id], name: "inventory_transfers_to_branch_fk" }).onDelete("restrict"),
  check("inventory_transfers_different_branches_check", sql`${t.fromBranchId} <> ${t.toBranchId}`),
  check("inventory_transfers_status_check", sql`${t.status} in ('draft','submitted','approved','dispatched','partially_received','received','cancelled')`),
  index("inventory_transfers_org_from_created_idx").on(t.organizationId, t.fromBranchId, t.createdAt),
  index("inventory_transfers_org_to_created_idx").on(t.organizationId, t.toBranchId, t.createdAt),
  index("inventory_transfers_org_status_idx").on(t.organizationId, t.status),
]);

export const inventoryTransferLines = pgTable("inventory_transfer_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  transferId: uuid("transfer_id").notNull(),
  productId: uuid("product_id").notNull(),
  requestedQuantity: numeric("requested_quantity", { precision: 14, scale: 3 }).notNull(),
  dispatchedQuantity: numeric("dispatched_quantity", { precision: 14, scale: 3 }).default("0").notNull(),
  receivedQuantity: numeric("received_quantity", { precision: 14, scale: 3 }).default("0").notNull(),
  discrepancyReason: varchar("discrepancy_reason", { length: 500 }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.transferId], foreignColumns: [inventoryTransfers.organizationId, inventoryTransfers.id], name: "inventory_transfer_lines_transfer_fk" }).onDelete("cascade"),
  foreignKey({ columns: [t.organizationId, t.productId], foreignColumns: [inventoryProducts.organizationId, inventoryProducts.id], name: "inventory_transfer_lines_product_fk" }).onDelete("restrict"),
  uniqueIndex("inventory_transfer_lines_product_unique").on(t.organizationId, t.transferId, t.productId),
  check("inventory_transfer_lines_requested_positive_check", sql`${t.requestedQuantity} > 0`),
  check("inventory_transfer_lines_dispatched_nonnegative_check", sql`${t.dispatchedQuantity} >= 0`),
  check("inventory_transfer_lines_received_nonnegative_check", sql`${t.receivedQuantity} >= 0`),
  check("inventory_transfer_lines_received_not_over_dispatched_check", sql`${t.receivedQuantity} <= ${t.dispatchedQuantity}`),
  index("inventory_transfer_lines_transfer_idx").on(t.organizationId, t.transferId),
]);
