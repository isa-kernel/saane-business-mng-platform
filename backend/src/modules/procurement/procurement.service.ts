
import { and, asc, desc, eq, gte, ilike, inArray, or, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "../../db/client";
import {
  auditLogs, branches, organizations, modules, inventoryProducts, inventoryStockBalances, inventoryStockMovements,
  procurementSuppliers, procurementRequisitions, procurementRequisitionLines, procurementPurchaseOrders, procurementPurchaseOrderLines,
  procurementReceipts, procurementReceiptLines, procurementSupplierReturns, procurementSupplierReturnLines, procurementBillMatches, financeBills, organizationModules,
} from "../../db/schema";

export class ProcurementError extends Error {
  constructor(message: string, public readonly statusCode: number, public readonly code: string) { super(message); this.name = "ProcurementError"; }
}
export interface ProcurementContext { organizationId: string; userId: string; ipAddress: string | null; userAgent: string | null; }
const n = (v: string | number | null | undefined) => Number(v ?? 0);
const money = (v: number) => Number(v.toFixed(2));
const doc = (prefix: string) => `${prefix}-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`;
async function audit(tx: any, c: ProcurementContext, action: string, type: string, id: string, values: unknown, branchId?: string) {
  const [m] = await tx.select({ id: modules.id }).from(modules).where(eq(modules.key, "procurement")).limit(1);
  await tx.insert(auditLogs).values({ organizationId: c.organizationId, userId: c.userId, branchId: branchId ?? null, moduleId: m?.id ?? null, action, entityType: type, entityId: id, newValues: values as object, metadata: { source: "procurement" }, outcome: "success", ipAddress: c.ipAddress, userAgent: c.userAgent });
}
async function branchExists(tx: any, org: string, branch: string) {
  const [r] = await tx.select({ id: branches.id }).from(branches).where(and(eq(branches.id, branch), eq(branches.organizationId, org), eq(branches.status, "active"))).limit(1);
  if (!r) throw new ProcurementError("Active branch not found in this organization.", 404, "BRANCH_NOT_FOUND");
}
async function supplierExists(tx: any, org: string, id: string, active = false) {
  const [r] = await tx.select().from(procurementSuppliers).where(and(eq(procurementSuppliers.id, id), eq(procurementSuppliers.organizationId, org), ...(active ? [eq(procurementSuppliers.status, "active")] : []))).limit(1);
  if (!r) throw new ProcurementError("Supplier not found or inactive.", 404, "SUPPLIER_NOT_FOUND"); return r;
}
export async function createRequisition(c: ProcurementContext, branch: string, input: any) {
  return db.transaction(async tx => {
    await branchExists(tx, c.organizationId, branch);
    const productIds: string[] = [...new Set<string>(input.lines.map((l: any) => l.productId))];
    const products = await tx.select({ id: inventoryProducts.id, isActive: inventoryProducts.isActive }).from(inventoryProducts).where(and(eq(inventoryProducts.organizationId, c.organizationId), inArray(inventoryProducts.id, productIds)));
    if (products.length !== productIds.length || products.some(p => !p.isActive)) throw new ProcurementError("One or more products are missing or inactive.", 400, "INVALID_PRODUCTS");
    const [request] = await tx.insert(procurementRequisitions).values({ organizationId: c.organizationId, branchId: branch, requestNumber: doc("PR"), requestedDate: input.requestedDate, requiredDate: input.requiredDate ?? null, purpose: input.purpose, status: "draft", createdBy: c.userId }).returning();
    const lines = await tx.insert(procurementRequisitionLines).values(input.lines.map((l: any) => ({ organizationId: c.organizationId, requisitionId: request.id, productId: l.productId, description: l.description, quantity: String(l.quantity), estimatedUnitCost: String(l.estimatedUnitCost) }))).returning();
    await audit(tx, c, "procurement.requisition.created", "procurement_requisition", request.id, { request, lines }, branch); return { request, lines };
  });
}
export async function updateRequisition(c: ProcurementContext, branch: string, id: string, input: any) {
  return db.transaction(async tx => {
    const [old] = await tx.select().from(procurementRequisitions).where(and(eq(procurementRequisitions.id, id), eq(procurementRequisitions.organizationId, c.organizationId), eq(procurementRequisitions.branchId, branch))).limit(1);
    if (!old) throw new ProcurementError("Purchase requisition not found.", 404, "REQUISITION_NOT_FOUND");
    if (old.status !== "draft") throw new ProcurementError("Only draft requisitions can be edited.", 409, "REQUISITION_NOT_EDITABLE");
    const productIds: string[] = [...new Set<string>(input.lines.map((l: any) => l.productId))];
    const products = await tx.select({ id: inventoryProducts.id, isActive: inventoryProducts.isActive }).from(inventoryProducts).where(and(eq(inventoryProducts.organizationId, c.organizationId), inArray(inventoryProducts.id, productIds)));
    if (products.length !== productIds.length || products.some(p => !p.isActive)) throw new ProcurementError("One or more products are missing or inactive.", 400, "INVALID_PRODUCTS");
    const [request] = await tx.update(procurementRequisitions).set({ requestedDate: input.requestedDate, requiredDate: input.requiredDate ?? null, purpose: input.purpose, updatedAt: new Date() }).where(eq(procurementRequisitions.id, id)).returning();
    await tx.delete(procurementRequisitionLines).where(and(eq(procurementRequisitionLines.organizationId, c.organizationId), eq(procurementRequisitionLines.requisitionId, id)));
    const lines = await tx.insert(procurementRequisitionLines).values(input.lines.map((l: any) => ({ organizationId: c.organizationId, requisitionId: id, productId: l.productId, description: l.description, quantity: String(l.quantity), estimatedUnitCost: String(l.estimatedUnitCost) }))).returning();
    await audit(tx, c, "procurement.requisition.updated", "procurement_requisition", id, { request, lines }, branch); return { request, lines };
  });
}
export async function listRequisitions(org: string, branch: string, filters: any) {
  const where = and(eq(procurementRequisitions.organizationId, org), eq(procurementRequisitions.branchId, branch), filters.status ? eq(procurementRequisitions.status, filters.status) : undefined, filters.from ? gte(procurementRequisitions.requestedDate, filters.from) : undefined, filters.to ? sql`${procurementRequisitions.requestedDate} <= ${filters.to}` : undefined, filters.q ? ilike(procurementRequisitions.requestNumber, `%${filters.q}%`) : undefined);
  const [items, total] = await Promise.all([db.select().from(procurementRequisitions).where(where).orderBy(desc(procurementRequisitions.createdAt)).limit(filters.limit).offset((filters.page - 1) * filters.limit), db.select({ count: sql<number>`count(*)::int` }).from(procurementRequisitions).where(where)]);
  return { items, total: total[0]?.count ?? 0, page: filters.page, limit: filters.limit };
}
export async function requisitionDetails(org: string, branch: string, id: string) {
  const [request] = await db.select().from(procurementRequisitions).where(and(eq(procurementRequisitions.id, id), eq(procurementRequisitions.organizationId, org), eq(procurementRequisitions.branchId, branch))).limit(1);
  if (!request) throw new ProcurementError("Purchase requisition not found.", 404, "REQUISITION_NOT_FOUND");
  const lines = await db.select({ line: procurementRequisitionLines, productName: inventoryProducts.name }).from(procurementRequisitionLines).innerJoin(inventoryProducts, eq(inventoryProducts.id, procurementRequisitionLines.productId)).where(and(eq(procurementRequisitionLines.organizationId, org), eq(procurementRequisitionLines.requisitionId, id)));
  return { request, lines };
}
export async function transitionRequisition(c: ProcurementContext, branch: string, id: string, action: "submit" | "approve" | "reject" | "cancel") {
  return db.transaction(async tx => {
    const [r] = await tx.select().from(procurementRequisitions).where(and(eq(procurementRequisitions.id, id), eq(procurementRequisitions.organizationId, c.organizationId), eq(procurementRequisitions.branchId, branch))).limit(1);
    if (!r) throw new ProcurementError("Purchase requisition not found.", 404, "REQUISITION_NOT_FOUND");
    const allowed: any = { submit: ["draft"], approve: ["submitted"], reject: ["submitted"], cancel: ["draft", "submitted", "rejected"] };
    if (!allowed[action].includes(r.status)) throw new ProcurementError(`Cannot ${action} a requisition in ${r.status} status.`, 409, "INVALID_REQUISITION_TRANSITION");
    if (action === "approve" && r.createdBy === c.userId) throw new ProcurementError("The requisition creator cannot approve their own request.", 403, "SELF_APPROVAL_NOT_ALLOWED");
    const status: any = { submit: "submitted", approve: "approved", reject: "rejected", cancel: "cancelled" }[action];
    const [updated] = await tx.update(procurementRequisitions).set({ status, updatedAt: new Date(), ...(action === "approve" ? { approvedBy: c.userId, approvedAt: new Date() } : {}) }).where(eq(procurementRequisitions.id, id)).returning();
    await audit(tx, c, `procurement.requisition.${action}`, "procurement_requisition", id, { status }, branch); return updated;
  });
}
export async function convertRequisition(c: ProcurementContext, branch: string, id: string, input: any) {
  return db.transaction(async tx => {
    const [r] = await tx.select().from(procurementRequisitions).where(and(eq(procurementRequisitions.id, id), eq(procurementRequisitions.organizationId, c.organizationId), eq(procurementRequisitions.branchId, branch))).limit(1);
    if (!r) throw new ProcurementError("Purchase requisition not found.", 404, "REQUISITION_NOT_FOUND");
    if (r.status !== "approved") throw new ProcurementError("Only approved requisitions can be converted to purchase orders.", 409, "REQUISITION_NOT_APPROVED");
    await supplierExists(tx, c.organizationId, input.supplierId, true);
    const lines = await tx.select().from(procurementRequisitionLines).where(and(eq(procurementRequisitionLines.organizationId, c.organizationId), eq(procurementRequisitionLines.requisitionId, id)));
    const subtotal = money(lines.reduce((sum: number, l: any) => sum + n(l.quantity) * n(l.estimatedUnitCost), 0));
    const [order] = await tx.insert(procurementPurchaseOrders).values({ organizationId: c.organizationId, branchId: branch, supplierId: input.supplierId, orderNumber: doc("PO"), orderDate: input.orderDate, expectedDate: input.expectedDate ?? r.requiredDate, currency: input.currency, subtotal: String(subtotal), discountTotal: "0", taxTotal: "0", total: String(subtotal), status: "draft", notes: input.notes ?? r.purpose, createdBy: c.userId }).returning();
    const poLines = await tx.insert(procurementPurchaseOrderLines).values(lines.map((l: any) => ({ organizationId: c.organizationId, purchaseOrderId: order.id, productId: l.productId, description: l.description, quantity: l.quantity, unitCost: l.estimatedUnitCost, discountAmount: "0", taxAmount: "0", lineTotal: String(money(n(l.quantity) * n(l.estimatedUnitCost))) }))).returning();
    const [updated] = await tx.update(procurementRequisitions).set({ status: "converted", updatedAt: new Date() }).where(and(eq(procurementRequisitions.id, id), eq(procurementRequisitions.status, "approved"))).returning();
    if (!updated) throw new ProcurementError("Requisition status changed during conversion.", 409, "REQUISITION_CHANGED");
    await audit(tx, c, "procurement.requisition.converted", "procurement_requisition", id, { purchaseOrderId: order.id }, branch);
    await audit(tx, c, "procurement.purchase_order.created_from_requisition", "procurement_purchase_order", order.id, { order, lines: poLines }, branch);
    return { requisition: updated, order, lines: poLines };
  });
}
export async function listSuppliers(org: string, q?: string) {
  return db.select().from(procurementSuppliers).where(and(eq(procurementSuppliers.organizationId, org), q ? or(ilike(procurementSuppliers.name, `%${q}%`), ilike(procurementSuppliers.code, `%${q}%`), ilike(procurementSuppliers.email, `%${q}%`)) : undefined)).orderBy(asc(procurementSuppliers.name));
}
export async function createSupplier(c: ProcurementContext, input: any) {
  try {
    return await db.transaction(async tx => {
      const [r] = await tx.insert(procurementSuppliers).values({ organizationId: c.organizationId, ...input, paymentTermsDays: String(input.paymentTermsDays ?? 0), createdBy: c.userId }).returning();
      await audit(tx, c, "procurement.supplier.created", "procurement_supplier", r.id, r); return r;
    });
  } catch (e) { if ((e as any)?.code === "23505") throw new ProcurementError("Supplier code already exists.", 409, "SUPPLIER_CODE_EXISTS"); throw e; }
}
export async function updateSupplier(c: ProcurementContext, id: string, input: any) {
  return db.transaction(async tx => {
    const [old] = await tx.select().from(procurementSuppliers).where(and(eq(procurementSuppliers.id, id), eq(procurementSuppliers.organizationId, c.organizationId))).limit(1);
    if (!old) throw new ProcurementError("Supplier not found.", 404, "SUPPLIER_NOT_FOUND");
    const [r] = await tx.update(procurementSuppliers).set({ ...input, ...(input.paymentTermsDays !== undefined ? { paymentTermsDays: String(input.paymentTermsDays) } : {}), updatedAt: new Date() }).where(and(eq(procurementSuppliers.id, id), eq(procurementSuppliers.organizationId, c.organizationId))).returning();
    await audit(tx, c, "procurement.supplier.updated", "procurement_supplier", id, { before: old, after: r }); return r;
  });
}
export async function listOrders(org: string, branch: string, filters: any) {
  const where = and(eq(procurementPurchaseOrders.organizationId, org), eq(procurementPurchaseOrders.branchId, branch),
    filters.status ? eq(procurementPurchaseOrders.status, filters.status) : undefined,
    filters.from ? gte(procurementPurchaseOrders.orderDate, filters.from) : undefined,
    filters.to ? sql`${procurementPurchaseOrders.orderDate} <= ${filters.to}` : undefined,
    filters.q ? or(ilike(procurementPurchaseOrders.orderNumber, `%${filters.q}%`)) : undefined);
  const [rows, count] = await Promise.all([
    db.select().from(procurementPurchaseOrders).where(where).orderBy(desc(procurementPurchaseOrders.createdAt)).limit(filters.limit).offset((filters.page - 1) * filters.limit),
    db.select({ count: sql<number>`count(*)::int` }).from(procurementPurchaseOrders).where(where)
  ]);
  return { items: rows, total: count[0]?.count ?? 0, page: filters.page, limit: filters.limit };
}
export async function createOrder(c: ProcurementContext, branch: string, input: any) {
  return db.transaction(async tx => {
    await branchExists(tx, c.organizationId, branch); await supplierExists(tx, c.organizationId, input.supplierId, true);
    const productIds: string[] = [...new Set<string>(input.lines.map((l: any) => l.productId))];
    const products = await tx.select({ id: inventoryProducts.id, name: inventoryProducts.name, isActive: inventoryProducts.isActive }).from(inventoryProducts).where(and(eq(inventoryProducts.organizationId, c.organizationId), inArray(inventoryProducts.id, productIds)));
    if (products.length !== productIds.length || products.some(p => !p.isActive)) throw new ProcurementError("One or more products are missing or inactive.", 400, "INVALID_PRODUCTS");
    const subtotal = money(input.lines.reduce((s: number, l: any) => s + l.quantity * l.unitCost, 0));
    const discount = money(input.lines.reduce((s: number, l: any) => s + l.discountAmount, 0));
    const tax = money(input.lines.reduce((s: number, l: any) => s + l.taxAmount, 0));
    if (discount > subtotal) throw new ProcurementError("Total discount cannot exceed subtotal.", 400, "INVALID_DISCOUNT");
    const total = money(subtotal - discount + tax);
    const [order] = await tx.insert(procurementPurchaseOrders).values({ organizationId: c.organizationId, branchId: branch, supplierId: input.supplierId, orderNumber: doc("PO"), orderDate: input.orderDate, expectedDate: input.expectedDate ?? null, currency: input.currency, subtotal: String(subtotal), discountTotal: String(discount), taxTotal: String(tax), total: String(total), notes: input.notes ?? null, createdBy: c.userId, status: "draft" }).returning();
    const lines = await tx.insert(procurementPurchaseOrderLines).values(input.lines.map((l: any) => ({ organizationId: c.organizationId, purchaseOrderId: order.id, productId: l.productId, description: l.description, quantity: String(l.quantity), unitCost: String(l.unitCost), discountAmount: String(l.discountAmount), taxAmount: String(l.taxAmount), lineTotal: String(money(l.quantity * l.unitCost - l.discountAmount + l.taxAmount)) }))).returning();
    await audit(tx, c, "procurement.purchase_order.created", "procurement_purchase_order", order.id, { order, lines }, branch); return { order, lines };
  });
}
export async function updateOrder(c: ProcurementContext, branch: string, id: string, input: any) {
  return db.transaction(async tx => {
    const [old] = await tx.select().from(procurementPurchaseOrders).where(and(eq(procurementPurchaseOrders.id, id), eq(procurementPurchaseOrders.organizationId, c.organizationId), eq(procurementPurchaseOrders.branchId, branch))).limit(1);
    if (!old) throw new ProcurementError("Purchase order not found.", 404, "PURCHASE_ORDER_NOT_FOUND");
    if (old.status !== "draft") throw new ProcurementError("Only draft purchase orders can be edited.", 409, "ORDER_NOT_EDITABLE");
    await supplierExists(tx, c.organizationId, input.supplierId, true);
    const productIds: string[] = [...new Set<string>(input.lines.map((l: any) => l.productId))];
    const products = await tx.select({ id: inventoryProducts.id, isActive: inventoryProducts.isActive }).from(inventoryProducts).where(and(eq(inventoryProducts.organizationId, c.organizationId), inArray(inventoryProducts.id, productIds)));
    if (products.length !== productIds.length || products.some(p => !p.isActive)) throw new ProcurementError("One or more products are missing or inactive.", 400, "INVALID_PRODUCTS");
    const subtotal = money(input.lines.reduce((s: number, l: any) => s + l.quantity * l.unitCost, 0));
    const discount = money(input.lines.reduce((s: number, l: any) => s + l.discountAmount, 0));
    const tax = money(input.lines.reduce((s: number, l: any) => s + l.taxAmount, 0));
    if (discount > subtotal) throw new ProcurementError("Total discount cannot exceed subtotal.", 400, "INVALID_DISCOUNT");
    const total = money(subtotal - discount + tax);
    const [order] = await tx.update(procurementPurchaseOrders).set({ supplierId: input.supplierId, orderDate: input.orderDate, expectedDate: input.expectedDate ?? null, currency: input.currency, subtotal: String(subtotal), discountTotal: String(discount), taxTotal: String(tax), total: String(total), notes: input.notes ?? null, updatedAt: new Date() }).where(eq(procurementPurchaseOrders.id, id)).returning();
    await tx.delete(procurementPurchaseOrderLines).where(and(eq(procurementPurchaseOrderLines.organizationId, c.organizationId), eq(procurementPurchaseOrderLines.purchaseOrderId, id)));
    const lines = await tx.insert(procurementPurchaseOrderLines).values(input.lines.map((l: any) => ({ organizationId: c.organizationId, purchaseOrderId: id, productId: l.productId, description: l.description, quantity: String(l.quantity), unitCost: String(l.unitCost), discountAmount: String(l.discountAmount), taxAmount: String(l.taxAmount), lineTotal: String(money(l.quantity * l.unitCost - l.discountAmount + l.taxAmount)) }))).returning();
    await audit(tx, c, "procurement.purchase_order.updated", "procurement_purchase_order", id, { order, lines }, branch); return { order, lines };
  });
}
export async function getOrder(org: string, branch: string, id: string) {
  const [order] = await db.select().from(procurementPurchaseOrders).where(and(eq(procurementPurchaseOrders.id, id), eq(procurementPurchaseOrders.organizationId, org), eq(procurementPurchaseOrders.branchId, branch))).limit(1);
  if (!order) throw new ProcurementError("Purchase order not found.", 404, "PURCHASE_ORDER_NOT_FOUND");
  const [supplier, lines, receipts] = await Promise.all([
    db.select().from(procurementSuppliers).where(and(eq(procurementSuppliers.id, order.supplierId), eq(procurementSuppliers.organizationId, org))).limit(1),
    db.select({ line: procurementPurchaseOrderLines, product: inventoryProducts.name }).from(procurementPurchaseOrderLines).innerJoin(inventoryProducts, eq(inventoryProducts.id, procurementPurchaseOrderLines.productId)).where(and(eq(procurementPurchaseOrderLines.organizationId, org), eq(procurementPurchaseOrderLines.purchaseOrderId, id))),
    db.select().from(procurementReceipts).where(and(eq(procurementReceipts.organizationId, org), eq(procurementReceipts.purchaseOrderId, id))).orderBy(desc(procurementReceipts.createdAt))
  ]);
  return { order, supplier: supplier[0], lines, receipts };
}
export async function transitionOrder(c: ProcurementContext, branch: string, id: string, action: "submit" | "approve" | "reject" | "issue" | "cancel", reason?: string | null) {
  return db.transaction(async tx => {
    const [o] = await tx.select().from(procurementPurchaseOrders).where(and(eq(procurementPurchaseOrders.id, id), eq(procurementPurchaseOrders.organizationId, c.organizationId), eq(procurementPurchaseOrders.branchId, branch))).limit(1);
    if (!o) throw new ProcurementError("Purchase order not found.", 404, "PURCHASE_ORDER_NOT_FOUND");
    const allowed: any = { submit: ["draft"], approve: ["submitted"], reject: ["submitted"], issue: ["approved"], cancel: ["draft", "submitted", "approved", "rejected"] };
    if (!allowed[action].includes(o.status)) throw new ProcurementError(`Cannot ${action} a purchase order in ${o.status} status.`, 409, "INVALID_ORDER_TRANSITION");
    if (action === "approve" && o.createdBy === c.userId) throw new ProcurementError("The purchase order creator cannot approve their own purchase order.", 403, "SELF_APPROVAL_NOT_ALLOWED");
    const status: any = { submit: "submitted", approve: "approved", reject: "rejected", issue: "issued", cancel: "cancelled" }[action];
    const [r] = await tx.update(procurementPurchaseOrders).set({ status, updatedAt: new Date(), ...(action === "approve" ? { approvedBy: c.userId, approvedAt: new Date() } : {}) }).where(eq(procurementPurchaseOrders.id, id)).returning();
    await audit(tx, c, `procurement.purchase_order.${action}`, "procurement_purchase_order", id, { status, reason: reason ?? null }, branch); return r;
  });
}
export async function receiveOrder(c: ProcurementContext, branch: string, id: string, input: any) {
  return db.transaction(async tx => {
    const [o] = await tx.select().from(procurementPurchaseOrders).where(and(eq(procurementPurchaseOrders.id, id), eq(procurementPurchaseOrders.organizationId, c.organizationId), eq(procurementPurchaseOrders.branchId, branch))).limit(1);
    if (!o) throw new ProcurementError("Purchase order not found.", 404, "PURCHASE_ORDER_NOT_FOUND");
    if (!["issued", "partially_received"].includes(o.status)) throw new ProcurementError("Only issued purchase orders can receive goods.", 409, "ORDER_NOT_RECEIVABLE");
    const lines = await tx.select().from(procurementPurchaseOrderLines).where(and(eq(procurementPurchaseOrderLines.organizationId, c.organizationId), eq(procurementPurchaseOrderLines.purchaseOrderId, id)));
    const lineMap = new Map(lines.map((l: any) => [l.id, l]));
    for (const item of input.lines) {
      const l: any = lineMap.get(item.purchaseOrderLineId);
      if (!l) throw new ProcurementError("A receipt line does not belong to this purchase order.", 400, "INVALID_RECEIPT_LINE");
      if (n(l.receivedQuantity) + item.quantityReceived > n(l.quantity) + 0.000001) throw new ProcurementError("Received quantity cannot exceed the ordered quantity.", 400, "OVER_RECEIPT");
    }
    const [receipt] = await tx.insert(procurementReceipts).values({ organizationId: c.organizationId, branchId: branch, purchaseOrderId: id, receiptNumber: doc("GRN"), receivedDate: input.receivedDate, deliveryNote: input.deliveryNote ?? null, notes: input.notes ?? null, receivedBy: c.userId }).returning();
    for (const item of input.lines) {
      const l: any = lineMap.get(item.purchaseOrderLineId);
      await tx.insert(procurementReceiptLines).values({ organizationId: c.organizationId, receiptId: receipt.id, purchaseOrderLineId: l.id, productId: l.productId, quantityReceived: String(item.quantityReceived) });
      const [p] = await tx.select({ trackInventory: inventoryProducts.trackInventory }).from(inventoryProducts).where(and(eq(inventoryProducts.id, l.productId), eq(inventoryProducts.organizationId, c.organizationId))).limit(1);
      if (p?.trackInventory) {
        const [balance] = await tx.insert(inventoryStockBalances).values({ organizationId: c.organizationId, branchId: branch, productId: l.productId, quantityOnHand: String(item.quantityReceived) }).onConflictDoUpdate({ target: [inventoryStockBalances.organizationId, inventoryStockBalances.branchId, inventoryStockBalances.productId], set: { quantityOnHand: sql`${inventoryStockBalances.quantityOnHand} + ${item.quantityReceived}`, updatedAt: new Date() } }).returning({ quantityOnHand: inventoryStockBalances.quantityOnHand });
        const after = n(balance.quantityOnHand), before = after - item.quantityReceived;
        await tx.insert(inventoryStockMovements).values({ organizationId: c.organizationId, branchId: branch, productId: l.productId, movementType: "procurement_receipt", quantityChange: String(item.quantityReceived), quantityBefore: String(before), quantityAfter: String(after), reason: `Goods received against ${o.orderNumber}`, referenceType: "procurement_receipt", referenceId: receipt.id, createdBy: c.userId });
      }
      const [updatedLine] = await tx.update(procurementPurchaseOrderLines).set({ receivedQuantity: sql`${procurementPurchaseOrderLines.receivedQuantity} + ${item.quantityReceived}` }).where(and(eq(procurementPurchaseOrderLines.id, l.id), sql`${procurementPurchaseOrderLines.receivedQuantity} + ${item.quantityReceived} <= ${procurementPurchaseOrderLines.quantity}`)).returning({ id: procurementPurchaseOrderLines.id });
      if (!updatedLine) throw new ProcurementError("Received quantity changed while processing. Retry the receipt.", 409, "RECEIPT_QUANTITY_CHANGED");
    }
    const updated = await tx.select().from(procurementPurchaseOrderLines).where(and(eq(procurementPurchaseOrderLines.organizationId, c.organizationId), eq(procurementPurchaseOrderLines.purchaseOrderId, id)));
    const complete = updated.every((l: any) => n(l.receivedQuantity) >= n(l.quantity) - 0.000001);
    const [order] = await tx.update(procurementPurchaseOrders).set({ status: complete ? "received" : "partially_received", updatedAt: new Date() }).where(eq(procurementPurchaseOrders.id, id)).returning();
    await audit(tx, c, "procurement.goods_received", "procurement_receipt", receipt.id, { receipt, orderStatus: order.status, lines: input.lines }, branch);
    return { receipt, order };
  });
}
export async function listReceipts(org: string, branch: string, filters: any) {
  return db.select().from(procurementReceipts).where(and(eq(procurementReceipts.organizationId, org), eq(procurementReceipts.branchId, branch), filters.from ? gte(procurementReceipts.receivedDate, filters.from) : undefined, filters.to ? sql`${procurementReceipts.receivedDate} <= ${filters.to}` : undefined)).orderBy(desc(procurementReceipts.createdAt)).limit(filters.limit).offset((filters.page - 1) * filters.limit);
}
export async function createSupplierReturn(c: ProcurementContext, branch: string, input: any) {
  return db.transaction(async tx => {
    await branchExists(tx, c.organizationId, branch); await supplierExists(tx, c.organizationId, input.supplierId);
    if (input.purchaseOrderId) {
      const [o] = await tx.select({ id: procurementPurchaseOrders.id, supplierId: procurementPurchaseOrders.supplierId }).from(procurementPurchaseOrders).where(and(eq(procurementPurchaseOrders.id, input.purchaseOrderId), eq(procurementPurchaseOrders.organizationId, c.organizationId), eq(procurementPurchaseOrders.branchId, branch))).limit(1);
      if (!o || o.supplierId !== input.supplierId) throw new ProcurementError("Purchase order does not belong to this supplier and branch.", 400, "INVALID_PURCHASE_ORDER");
    }
    const [r] = await tx.insert(procurementSupplierReturns).values({ organizationId: c.organizationId, branchId: branch, supplierId: input.supplierId, purchaseOrderId: input.purchaseOrderId ?? null, returnNumber: doc("SR"), returnDate: input.returnDate, reason: input.reason, createdBy: c.userId, status: "draft" }).returning();
    const lines = await tx.insert(procurementSupplierReturnLines).values(input.lines.map((l: any) => ({ organizationId: c.organizationId, returnId: r.id, productId: l.productId, quantity: String(l.quantity), unitCost: String(l.unitCost) }))).returning();
    await audit(tx, c, "procurement.supplier_return.created", "procurement_supplier_return", r.id, { return: r, lines }, branch); return { return: r, lines };
  });
}
export async function transitionSupplierReturn(c: ProcurementContext, branch: string, id: string, action: "submit" | "approve" | "reject" | "complete" | "cancel", reason?: string | null) {
  return db.transaction(async tx => {
    const [r] = await tx.select().from(procurementSupplierReturns).where(and(eq(procurementSupplierReturns.id, id), eq(procurementSupplierReturns.organizationId, c.organizationId), eq(procurementSupplierReturns.branchId, branch))).limit(1);
    if (!r) throw new ProcurementError("Supplier return not found.", 404, "SUPPLIER_RETURN_NOT_FOUND");
    const allowed: any = { submit: ["draft"], approve: ["submitted"], reject: ["submitted"], complete: ["approved"], cancel: ["draft", "submitted", "approved", "rejected"] };
    if (!allowed[action].includes(r.status)) throw new ProcurementError(`Cannot ${action} a supplier return in ${r.status} status.`, 409, "INVALID_RETURN_TRANSITION");
    if (action === "approve" && r.createdBy === c.userId) throw new ProcurementError("The supplier return creator cannot approve their own return.", 403, "SELF_APPROVAL_NOT_ALLOWED");
    if (action === "complete") {
      const lines = await tx.select().from(procurementSupplierReturnLines).where(and(eq(procurementSupplierReturnLines.organizationId, c.organizationId), eq(procurementSupplierReturnLines.returnId, id)));
      for (const l of lines) {
        const [product] = await tx.select({ trackInventory: inventoryProducts.trackInventory }).from(inventoryProducts).where(and(eq(inventoryProducts.id, l.productId), eq(inventoryProducts.organizationId, c.organizationId))).limit(1);
        if (!product?.trackInventory) continue;
        const qty = n(l.quantity);
        const [updated] = await tx.update(inventoryStockBalances).set({ quantityOnHand: sql`${inventoryStockBalances.quantityOnHand} - ${qty}`, updatedAt: new Date() }).where(and(eq(inventoryStockBalances.organizationId, c.organizationId), eq(inventoryStockBalances.branchId, branch), eq(inventoryStockBalances.productId, l.productId), gte(inventoryStockBalances.quantityOnHand, String(qty)))).returning({ quantityOnHand: inventoryStockBalances.quantityOnHand });
        if (!updated) throw new ProcurementError("Insufficient or changed stock to complete supplier return.", 409, "INSUFFICIENT_STOCK");
        const after = n(updated.quantityOnHand), before = after + qty;
        await tx.insert(inventoryStockMovements).values({ organizationId: c.organizationId, branchId: branch, productId: l.productId, movementType: "procurement_return", quantityChange: String(-qty), quantityBefore: String(before), quantityAfter: String(after), reason: `Supplier return ${r.returnNumber}`, referenceType: "procurement_supplier_return", referenceId: id, createdBy: c.userId });
      }
    }
    const status: any = { submit: "submitted", approve: "approved", reject: "rejected", complete: "completed", cancel: "cancelled" }[action];
    const [updated] = await tx.update(procurementSupplierReturns).set({ status, ...(action === "approve" ? { approvedBy: c.userId, approvedAt: new Date() } : {}) }).where(eq(procurementSupplierReturns.id, id)).returning();
    await audit(tx, c, `procurement.supplier_return.${action}`, "procurement_supplier_return", id, { status, reason: reason ?? null }, branch); return updated;
  });
}
export async function dashboard(org: string, branch: string) {
  const [orders, receipts, returns, suppliers] = await Promise.all([
    db.select({ status: procurementPurchaseOrders.status, count: sql<number>`count(*)::int`, total: sql<string>`coalesce(sum(${procurementPurchaseOrders.total}),0)` }).from(procurementPurchaseOrders).where(and(eq(procurementPurchaseOrders.organizationId, org), eq(procurementPurchaseOrders.branchId, branch))).groupBy(procurementPurchaseOrders.status),
    db.select({ count: sql<number>`count(*)::int` }).from(procurementReceipts).where(and(eq(procurementReceipts.organizationId, org), eq(procurementReceipts.branchId, branch))),
    db.select({ status: procurementSupplierReturns.status, count: sql<number>`count(*)::int` }).from(procurementSupplierReturns).where(and(eq(procurementSupplierReturns.organizationId, org), eq(procurementSupplierReturns.branchId, branch))).groupBy(procurementSupplierReturns.status),
    db.select({ count: sql<number>`count(*)::int` }).from(procurementSuppliers).where(and(eq(procurementSuppliers.organizationId, org), eq(procurementSuppliers.status, "active")))
  ]);
  return { purchaseOrders: orders, goodsReceipts: receipts[0]?.count ?? 0, supplierReturns: returns, activeSuppliers: suppliers[0]?.count ?? 0 };
}


/** Match an issued Finance bill to a received Procurement purchase order.
 * This does not create/pay/post a bill; Finance remains the payable ledger.
 */
export async function matchFinanceBill(c: ProcurementContext, branch: string, orderId: string, input: { financeBillId: string; supplierInvoiceReference: string }) {
  return db.transaction(async tx => {
    const [financeEnabled] = await tx.select({ id: organizationModules.id }).from(organizationModules)
      .innerJoin(modules, eq(modules.id, organizationModules.moduleId))
      .where(and(eq(organizationModules.organizationId, c.organizationId), eq(modules.key, "finance"), eq(organizationModules.status, "enabled"))).limit(1);
    if (!financeEnabled) throw new ProcurementError("Finance must be enabled for this organization before supplier bills can be matched.", 403, "FINANCE_MODULE_DISABLED");
    const [order] = await tx.select().from(procurementPurchaseOrders).where(and(eq(procurementPurchaseOrders.id, orderId), eq(procurementPurchaseOrders.organizationId, c.organizationId), eq(procurementPurchaseOrders.branchId, branch))).limit(1).for("update");
    if (!order) throw new ProcurementError("Purchase order not found.", 404, "PURCHASE_ORDER_NOT_FOUND");
    if (!(["partially_received", "received"] as string[]).includes(order.status)) throw new ProcurementError("Only purchase orders with received goods can be matched to a supplier bill.", 409, "ORDER_NOT_RECEIVED");
    const [organization] = await tx.select({ defaultCurrency: organizations.defaultCurrency }).from(organizations).where(eq(organizations.id, c.organizationId)).limit(1);
    if (organization && order.currency !== organization.defaultCurrency) throw new ProcurementError("Purchase order currency must match the organization accounting currency before it can be matched to a Finance bill.", 409, "PURCHASE_ORDER_CURRENCY_MISMATCH");
    const [bill] = await tx.select().from(financeBills).where(and(eq(financeBills.id, input.financeBillId), eq(financeBills.organizationId, c.organizationId), eq(financeBills.branchId, branch))).limit(1).for("update");
    if (!bill) throw new ProcurementError("Finance supplier bill not found in this organization and branch.", 404, "FINANCE_BILL_NOT_FOUND");
    if (!["issued", "partially_paid", "paid"].includes(bill.status)) throw new ProcurementError("Only issued Finance bills can be matched.", 409, "BILL_NOT_ISSUED");
    const [supplier] = await tx.select({ name: procurementSuppliers.name, id: procurementSuppliers.id }).from(procurementSuppliers).where(and(eq(procurementSuppliers.id, order.supplierId), eq(procurementSuppliers.organizationId, c.organizationId))).limit(1);
    if (!supplier || supplier.name.trim().toLocaleLowerCase() !== bill.supplierName.trim().toLocaleLowerCase()) throw new ProcurementError("The Finance bill supplier name does not match the purchase order supplier.", 409, "SUPPLIER_MISMATCH");
    const reference = input.supplierInvoiceReference.trim();
    if (bill.supplierReference && bill.supplierReference.trim().toLocaleLowerCase() !== reference.toLocaleLowerCase()) throw new ProcurementError("Supplier invoice reference does not match the reference recorded on the Finance bill.", 409, "SUPPLIER_REFERENCE_MISMATCH");
    if (Number(bill.amount) <= 0 || Number(bill.amount) > Number(order.total) + 0.009) throw new ProcurementError("The Finance bill amount exceeds the purchase order total or is invalid.", 409, "BILL_AMOUNT_EXCEEDS_ORDER");
    const [existing] = await tx.select().from(procurementBillMatches).where(and(eq(procurementBillMatches.organizationId, c.organizationId), eq(procurementBillMatches.financeBillId, bill.id))).limit(1);
    if (existing) throw new ProcurementError("This Finance bill has already been matched to a purchase order.", 409, "BILL_ALREADY_MATCHED");
    const current = await tx.select({ amount: procurementBillMatches.matchedAmount }).from(procurementBillMatches).where(and(eq(procurementBillMatches.organizationId, c.organizationId), eq(procurementBillMatches.purchaseOrderId, orderId)));
    const alreadyMatched = current.reduce((sum, row) => sum + n(row.amount), 0);
    const nextTotal = money(alreadyMatched + n(bill.amount));
    const [received] = await tx.select({ value: sql<string>`coalesce(sum(${procurementPurchaseOrderLines.lineTotal} * ${procurementReceiptLines.quantityReceived} / ${procurementPurchaseOrderLines.quantity}), 0)` })
      .from(procurementReceiptLines)
      .innerJoin(procurementReceipts, and(eq(procurementReceipts.organizationId, procurementReceiptLines.organizationId), eq(procurementReceipts.id, procurementReceiptLines.receiptId)))
      .innerJoin(procurementPurchaseOrderLines, and(eq(procurementPurchaseOrderLines.organizationId, procurementReceiptLines.organizationId), eq(procurementPurchaseOrderLines.id, procurementReceiptLines.purchaseOrderLineId)))
      .where(and(eq(procurementReceiptLines.organizationId, c.organizationId), eq(procurementReceipts.purchaseOrderId, orderId)));
    const receivedValue = n(received?.value);
    if (nextTotal > receivedValue + 0.009) throw new ProcurementError("Matched supplier bills would exceed the value of goods received against this purchase order.", 409, "RECEIVED_VALUE_EXCEEDED");
    const [match] = await tx.insert(procurementBillMatches).values({ organizationId: c.organizationId, branchId: branch, purchaseOrderId: orderId, financeBillId: bill.id, supplierInvoiceReference: reference, matchedAmount: n(bill.amount).toFixed(2), matchedBy: c.userId }).returning();
    await audit(tx, c, "procurement.finance_bill.matched", "procurement_bill_match", match.id, { purchaseOrderId: orderId, financeBillId: bill.id, amount: match.matchedAmount, matchedTotal: nextTotal }, branch);
    return { match, purchaseOrderTotal: order.total, receivedValue: receivedValue.toFixed(2), matchedTotal: nextTotal.toFixed(2), remainingReceivedValue: money(receivedValue - nextTotal).toFixed(2), reconciliationStatus: Math.abs(receivedValue - nextTotal) <= 0.009 ? "matched" : "partially_matched" };
  });
}

export async function listFinanceBillMatches(org: string, branch: string, orderId: string) {
  const [order] = await db.select({ id: procurementPurchaseOrders.id, total: procurementPurchaseOrders.total, orderNumber: procurementPurchaseOrders.orderNumber }).from(procurementPurchaseOrders).where(and(eq(procurementPurchaseOrders.id, orderId), eq(procurementPurchaseOrders.organizationId, org), eq(procurementPurchaseOrders.branchId, branch))).limit(1);
  if (!order) throw new ProcurementError("Purchase order not found.", 404, "PURCHASE_ORDER_NOT_FOUND");
  const rows = await db.select({ match: procurementBillMatches, billNumber: financeBills.billNumber, supplierName: financeBills.supplierName, billAmount: financeBills.amount, billStatus: financeBills.status, billDate: financeBills.billDate }).from(procurementBillMatches).innerJoin(financeBills, and(eq(financeBills.organizationId, procurementBillMatches.organizationId), eq(financeBills.id, procurementBillMatches.financeBillId))).where(and(eq(procurementBillMatches.organizationId, org), eq(procurementBillMatches.branchId, branch), eq(procurementBillMatches.purchaseOrderId, orderId))).orderBy(asc(procurementBillMatches.matchedAt));
  const matchedTotal = money(rows.reduce((sum, row) => sum + n(row.match.matchedAmount), 0));
  const [received] = await db.select({ value: sql<string>`coalesce(sum(${procurementPurchaseOrderLines.lineTotal} * ${procurementReceiptLines.quantityReceived} / ${procurementPurchaseOrderLines.quantity}), 0)` })
    .from(procurementReceiptLines)
    .innerJoin(procurementReceipts, and(eq(procurementReceipts.organizationId, procurementReceiptLines.organizationId), eq(procurementReceipts.id, procurementReceiptLines.receiptId)))
    .innerJoin(procurementPurchaseOrderLines, and(eq(procurementPurchaseOrderLines.organizationId, procurementReceiptLines.organizationId), eq(procurementPurchaseOrderLines.id, procurementReceiptLines.purchaseOrderLineId)))
    .where(and(eq(procurementReceiptLines.organizationId, org), eq(procurementReceipts.purchaseOrderId, orderId)));
  const receivedValue = n(received?.value);
  return { purchaseOrder: order, items: rows, receivedValue: receivedValue.toFixed(2), matchedTotal: matchedTotal.toFixed(2), remainingReceivedValue: money(receivedValue - matchedTotal).toFixed(2), reconciliationStatus: Math.abs(receivedValue - matchedTotal) <= 0.009 ? "matched" : matchedTotal > 0 ? "partially_matched" : "unmatched" };
}
