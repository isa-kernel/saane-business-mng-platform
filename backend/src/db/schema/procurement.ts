import { sql } from "drizzle-orm";
import { pgTable, uuid, varchar, text, numeric, date, timestamp, index, uniqueIndex, foreignKey, check } from "drizzle-orm/pg-core";
import { organizations, branches } from "./organizations";
import { users } from "./users";
import { inventoryProducts } from "./inventory";
import { financeBills } from "./finance";

export const procurementRequisitions = pgTable("procurement_requisitions", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  branchId: uuid("branch_id").notNull(),
  requestNumber: varchar("request_number", { length: 60 }).notNull(),
  requestedDate: date("requested_date", { mode: "string" }).notNull(),
  requiredDate: date("required_date", { mode: "string" }),
  purpose: varchar("purpose", { length: 500 }).notNull(),
  status: varchar("status", { length: 12 }).default("draft").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "restrict" }),
  approvedAt: timestamp("approved_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.branchId], foreignColumns: [branches.organizationId, branches.id], name: "procurement_requisitions_branch_fk" }).onDelete("restrict"),
  uniqueIndex("procurement_requisitions_org_number_unique").on(t.organizationId, t.requestNumber),
  uniqueIndex("procurement_requisitions_org_id_unique").on(t.organizationId, t.id),
  check("procurement_requisitions_status_check", sql`${t.status} in ('draft','submitted','approved','rejected','converted','cancelled')`),
  index("procurement_requisitions_org_branch_date_idx").on(t.organizationId, t.branchId, t.requestedDate),
]);

export const procurementRequisitionLines = pgTable("procurement_requisition_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  requisitionId: uuid("requisition_id").notNull(),
  productId: uuid("product_id").notNull(),
  description: varchar("description", { length: 300 }).notNull(),
  quantity: numeric("quantity", { precision: 14, scale: 3 }).notNull(),
  estimatedUnitCost: numeric("estimated_unit_cost", { precision: 16, scale: 2 }).default("0").notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.requisitionId], foreignColumns: [procurementRequisitions.organizationId, procurementRequisitions.id], name: "procurement_requisition_lines_request_fk" }).onDelete("cascade"),
  foreignKey({ columns: [t.organizationId, t.productId], foreignColumns: [inventoryProducts.organizationId, inventoryProducts.id], name: "procurement_requisition_lines_product_fk" }).onDelete("restrict"),
  check("procurement_requisition_lines_values_check", sql`${t.quantity} > 0 and ${t.estimatedUnitCost} >= 0`),
]);

export const procurementSuppliers = pgTable("procurement_suppliers", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  code: varchar("code", { length: 50 }).notNull(),
  name: varchar("name", { length: 180 }).notNull(),
  contactName: varchar("contact_name", { length: 180 }),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 40 }),
  taxNumber: varchar("tax_number", { length: 80 }),
  address: text("address"),
  paymentTermsDays: numeric("payment_terms_days", { precision: 5, scale: 0 }).default("0").notNull(),
  notes: text("notes"),
  status: varchar("status", { length: 12 }).default("active").notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("procurement_suppliers_org_code_unique").on(t.organizationId, t.code),
  uniqueIndex("procurement_suppliers_org_id_unique").on(t.organizationId, t.id),
  check("procurement_suppliers_status_check", sql`${t.status} in ('active','inactive')`),
  index("procurement_suppliers_org_name_idx").on(t.organizationId, t.name),
]);

export const procurementPurchaseOrders = pgTable("procurement_purchase_orders", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  branchId: uuid("branch_id").notNull(),
  supplierId: uuid("supplier_id").notNull(),
  orderNumber: varchar("order_number", { length: 60 }).notNull(),
  orderDate: date("order_date", { mode: "string" }).notNull(),
  expectedDate: date("expected_date", { mode: "string" }),
  currency: varchar("currency", { length: 3 }).notNull(),
  subtotal: numeric("subtotal", { precision: 16, scale: 2 }).default("0").notNull(),
  discountTotal: numeric("discount_total", { precision: 16, scale: 2 }).default("0").notNull(),
  taxTotal: numeric("tax_total", { precision: 16, scale: 2 }).default("0").notNull(),
  total: numeric("total", { precision: 16, scale: 2 }).default("0").notNull(),
  status: varchar("status", { length: 20 }).default("draft").notNull(),
  notes: text("notes"),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "restrict" }),
  approvedAt: timestamp("approved_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.branchId], foreignColumns: [branches.organizationId, branches.id], name: "procurement_po_branch_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.supplierId], foreignColumns: [procurementSuppliers.organizationId, procurementSuppliers.id], name: "procurement_po_supplier_fk" }).onDelete("restrict"),
  uniqueIndex("procurement_po_org_number_unique").on(t.organizationId, t.orderNumber),
  uniqueIndex("procurement_po_org_id_unique").on(t.organizationId, t.id),
  check("procurement_po_status_check", sql`${t.status} in ('draft','submitted','approved','rejected','issued','partially_received','received','cancelled')`),
  check("procurement_po_totals_check", sql`${t.subtotal} >= 0 and ${t.discountTotal} >= 0 and ${t.taxTotal} >= 0 and ${t.total} >= 0`),
  index("procurement_po_org_branch_date_idx").on(t.organizationId, t.branchId, t.orderDate),
]);

export const procurementPurchaseOrderLines = pgTable("procurement_purchase_order_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  purchaseOrderId: uuid("purchase_order_id").notNull(),
  productId: uuid("product_id").notNull(),
  description: varchar("description", { length: 300 }).notNull(),
  quantity: numeric("quantity", { precision: 14, scale: 3 }).notNull(),
  receivedQuantity: numeric("received_quantity", { precision: 14, scale: 3 }).default("0").notNull(),
  unitCost: numeric("unit_cost", { precision: 16, scale: 2 }).notNull(),
  discountAmount: numeric("discount_amount", { precision: 16, scale: 2 }).default("0").notNull(),
  taxAmount: numeric("tax_amount", { precision: 16, scale: 2 }).default("0").notNull(),
  lineTotal: numeric("line_total", { precision: 16, scale: 2 }).notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.purchaseOrderId], foreignColumns: [procurementPurchaseOrders.organizationId, procurementPurchaseOrders.id], name: "procurement_po_lines_order_fk" }).onDelete("cascade"),
  foreignKey({ columns: [t.organizationId, t.productId], foreignColumns: [inventoryProducts.organizationId, inventoryProducts.id], name: "procurement_po_lines_product_fk" }).onDelete("restrict"),
  uniqueIndex("procurement_purchase_order_lines_org_id_unique").on(t.organizationId, t.id),
  check("procurement_po_lines_quantity_check", sql`${t.quantity} > 0 and ${t.receivedQuantity} >= 0 and ${t.receivedQuantity} <= ${t.quantity}`),
  check("procurement_po_lines_cost_check", sql`${t.unitCost} >= 0 and ${t.discountAmount} >= 0 and ${t.taxAmount} >= 0 and ${t.lineTotal} >= 0`),
  index("procurement_po_lines_order_idx").on(t.organizationId, t.purchaseOrderId),
]);

export const procurementReceipts = pgTable("procurement_receipts", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  branchId: uuid("branch_id").notNull(),
  purchaseOrderId: uuid("purchase_order_id").notNull(),
  receiptNumber: varchar("receipt_number", { length: 60 }).notNull(),
  receivedDate: date("received_date", { mode: "string" }).notNull(),
  deliveryNote: varchar("delivery_note", { length: 120 }),
  notes: text("notes"),
  receivedBy: uuid("received_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.branchId], foreignColumns: [branches.organizationId, branches.id], name: "procurement_receipts_branch_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.purchaseOrderId], foreignColumns: [procurementPurchaseOrders.organizationId, procurementPurchaseOrders.id], name: "procurement_receipts_order_fk" }).onDelete("restrict"),
  uniqueIndex("procurement_receipts_org_number_unique").on(t.organizationId, t.receiptNumber),
  uniqueIndex("procurement_receipts_org_id_unique").on(t.organizationId, t.id),
  index("procurement_receipts_order_idx").on(t.organizationId, t.purchaseOrderId),
]);

export const procurementReceiptLines = pgTable("procurement_receipt_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  receiptId: uuid("receipt_id").notNull(),
  purchaseOrderLineId: uuid("purchase_order_line_id").notNull(),
  productId: uuid("product_id").notNull(),
  quantityReceived: numeric("quantity_received", { precision: 14, scale: 3 }).notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.receiptId], foreignColumns: [procurementReceipts.organizationId, procurementReceipts.id], name: "procurement_receipt_lines_receipt_fk" }).onDelete("cascade"),
  foreignKey({ columns: [t.organizationId, t.purchaseOrderLineId], foreignColumns: [procurementPurchaseOrderLines.organizationId, procurementPurchaseOrderLines.id], name: "procurement_receipt_lines_po_line_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.productId], foreignColumns: [inventoryProducts.organizationId, inventoryProducts.id], name: "procurement_receipt_lines_product_fk" }).onDelete("restrict"),
  check("procurement_receipt_lines_qty_check", sql`${t.quantityReceived} > 0`),
]);

export const procurementSupplierReturns = pgTable("procurement_supplier_returns", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  branchId: uuid("branch_id").notNull(),
  supplierId: uuid("supplier_id").notNull(),
  purchaseOrderId: uuid("purchase_order_id"),
  returnNumber: varchar("return_number", { length: 60 }).notNull(),
  returnDate: date("return_date", { mode: "string" }).notNull(),
  reason: varchar("reason", { length: 500 }).notNull(),
  status: varchar("status", { length: 12 }).default("draft").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "restrict" }),
  approvedAt: timestamp("approved_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.branchId], foreignColumns: [branches.organizationId, branches.id], name: "procurement_supplier_returns_branch_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.supplierId], foreignColumns: [procurementSuppliers.organizationId, procurementSuppliers.id], name: "procurement_supplier_returns_supplier_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.purchaseOrderId], foreignColumns: [procurementPurchaseOrders.organizationId, procurementPurchaseOrders.id], name: "procurement_supplier_returns_po_fk" }).onDelete("restrict"),
  uniqueIndex("procurement_supplier_returns_org_number_unique").on(t.organizationId, t.returnNumber),
  uniqueIndex("procurement_supplier_returns_org_id_unique").on(t.organizationId, t.id),
  check("procurement_supplier_returns_status_check", sql`${t.status} in ('draft','submitted','approved','rejected','completed','cancelled')`),
]);

export const procurementSupplierReturnLines = pgTable("procurement_supplier_return_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  returnId: uuid("return_id").notNull(),
  productId: uuid("product_id").notNull(),
  quantity: numeric("quantity", { precision: 14, scale: 3 }).notNull(),
  unitCost: numeric("unit_cost", { precision: 16, scale: 2 }).notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.returnId], foreignColumns: [procurementSupplierReturns.organizationId, procurementSupplierReturns.id], name: "procurement_supplier_return_lines_return_fk" }).onDelete("cascade"),
  foreignKey({ columns: [t.organizationId, t.productId], foreignColumns: [inventoryProducts.organizationId, inventoryProducts.id], name: "procurement_supplier_return_lines_product_fk" }).onDelete("restrict"),
  check("procurement_supplier_return_lines_qty_check", sql`${t.quantity} > 0 and ${t.unitCost} >= 0`),
]);

// Links a Finance supplier bill to its originating Procurement purchase order.
// Finance remains the source of truth for payable balances; this table is reconciliation metadata only.
export const procurementBillMatches = pgTable("procurement_bill_matches", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  branchId: uuid("branch_id").notNull(),
  purchaseOrderId: uuid("purchase_order_id").notNull(),
  financeBillId: uuid("finance_bill_id").notNull(),
  supplierInvoiceReference: varchar("supplier_invoice_reference", { length: 160 }).notNull(),
  matchedAmount: numeric("matched_amount", { precision: 16, scale: 2 }).notNull(),
  matchedBy: uuid("matched_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  matchedAt: timestamp("matched_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.branchId], foreignColumns: [branches.organizationId, branches.id], name: "procurement_bill_matches_branch_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.purchaseOrderId], foreignColumns: [procurementPurchaseOrders.organizationId, procurementPurchaseOrders.id], name: "procurement_bill_matches_order_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.financeBillId], foreignColumns: [financeBills.organizationId, financeBills.id], name: "procurement_bill_matches_finance_bill_fk" }).onDelete("restrict"),
  uniqueIndex("procurement_bill_matches_org_bill_unique").on(t.organizationId, t.financeBillId),
  check("procurement_bill_matches_amount_check", sql`${t.matchedAmount} > 0`),
  index("procurement_bill_matches_order_idx").on(t.organizationId, t.purchaseOrderId),
]);