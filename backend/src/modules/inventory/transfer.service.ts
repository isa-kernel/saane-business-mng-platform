import { randomBytes } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { auditLogs, branches, inventoryProducts, inventoryStockBalances, inventoryStockMovements, inventoryTransfers, inventoryTransferLines, membershipBranches, modules } from "../../db/schema";

export class TransferError extends Error {
  constructor(message: string, public readonly statusCode: number, public readonly code: string) { super(message); this.name = "TransferError"; }
}
export interface TransferContext { organizationId: string; userId: string; membershipId: string; accessScope: "organization" | "assigned_branches"; ipAddress: string | null; userAgent: string | null; }
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function audit(tx: Tx, ctx: TransferContext, action: string, transferId: string, values: unknown, previous?: unknown) {
  const [mod] = await tx.select({ id: modules.id }).from(modules).where(eq(modules.key, "inventory")).limit(1);
  await tx.insert(auditLogs).values({ organizationId: ctx.organizationId, userId: ctx.userId, moduleId: mod?.id ?? null, action, entityType: "inventory_transfer", entityId: transferId, newValues: values as object, previousValues: previous as object | undefined, metadata: { source: "inventory_transfer" }, outcome: "success", ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });
}
function numberCode() { const d = new Date(); return `TRF-${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}-${randomBytes(4).toString("hex").toUpperCase()}`; }
async function assertBranchAccess(tx: any, ctx: TransferContext, branchId: string) {
  const [branch] = await tx.select({ id: branches.id }).from(branches).where(and(eq(branches.id, branchId), eq(branches.organizationId, ctx.organizationId), eq(branches.status, "active"))).limit(1);
  if (!branch) throw new TransferError("An active branch in this organization was not found.", 404, "BRANCH_NOT_FOUND");
  if (ctx.accessScope === "assigned_branches") {
    const [assignment] = await tx.select({ branchId: membershipBranches.branchId }).from(membershipBranches).where(and(eq(membershipBranches.organizationId, ctx.organizationId), eq(membershipBranches.membershipId, ctx.membershipId), eq(membershipBranches.branchId, branchId))).limit(1);
    if (!assignment) throw new TransferError("You do not have access to both branches involved in this transfer.", 403, "BRANCH_ACCESS_DENIED");
  }
}
async function loadTransfer(tx: Tx, ctx: TransferContext, fromBranchId: string, transferId: string, lock = false) {
  const query = tx.select().from(inventoryTransfers).where(and(eq(inventoryTransfers.id, transferId), eq(inventoryTransfers.organizationId, ctx.organizationId), eq(inventoryTransfers.fromBranchId, fromBranchId)));
  const [transfer] = await (lock ? query.for("update") : query).limit(1);
  if (!transfer) throw new TransferError("Transfer not found.", 404, "TRANSFER_NOT_FOUND");
  await assertBranchAccess(tx, ctx, transfer.fromBranchId); await assertBranchAccess(tx, ctx, transfer.toBranchId);
  return transfer;
}
export async function createTransfer(ctx: TransferContext, fromBranchId: string, input: { toBranchId: string; notes?: string; items: { productId: string; quantity: number }[] }) {
  return db.transaction(async (tx) => {
    if (fromBranchId === input.toBranchId) throw new TransferError("Sending and receiving branches must be different.", 400, "SAME_BRANCH_TRANSFER");
    await assertBranchAccess(tx, ctx, fromBranchId); await assertBranchAccess(tx, ctx, input.toBranchId);
    const ids = input.items.map(x => x.productId);
    const products = await tx.select({ id: inventoryProducts.id }).from(inventoryProducts).where(and(eq(inventoryProducts.organizationId, ctx.organizationId), eq(inventoryProducts.isActive, true), eq(inventoryProducts.trackInventory, true), inArray(inventoryProducts.id, ids)));
    if (products.length !== ids.length) throw new TransferError("Every product must be active, track inventory, and belong to this organization.", 400, "INVALID_TRANSFER_PRODUCTS");
    const [transfer] = await tx.insert(inventoryTransfers).values({ organizationId: ctx.organizationId, transferNumber: numberCode(), fromBranchId, toBranchId: input.toBranchId, status: "draft", notes: input.notes || null, createdBy: ctx.userId }).returning();
    await tx.insert(inventoryTransferLines).values(input.items.map(i => ({ organizationId: ctx.organizationId, transferId: transfer.id, productId: i.productId, requestedQuantity: i.quantity.toFixed(3) })));
    await audit(tx, ctx, "inventory.transfer.created", transfer.id, { transferNumber: transfer.transferNumber, fromBranchId, toBranchId: input.toBranchId, lineCount: input.items.length });
    return transfer;
  });
}
export async function listTransfers(ctx: TransferContext, branchId: string, q: { status?: string; direction: "outgoing" | "incoming" | "all"; page: number; limit: number }) {
  await assertBranchAccess(db, ctx, branchId);
  const filters = [eq(inventoryTransfers.organizationId, ctx.organizationId)];
  if (q.direction === "outgoing") filters.push(eq(inventoryTransfers.fromBranchId, branchId));
  else if (q.direction === "incoming") filters.push(eq(inventoryTransfers.toBranchId, branchId));
  else filters.push(sql`(${inventoryTransfers.fromBranchId} = ${branchId} or ${inventoryTransfers.toBranchId} = ${branchId})` as any);
  if (q.status) filters.push(eq(inventoryTransfers.status, q.status as any));
  const where = and(...filters);
  const [items, counts] = await Promise.all([
    db.select({ id: inventoryTransfers.id, transferNumber: inventoryTransfers.transferNumber, fromBranchId: inventoryTransfers.fromBranchId, toBranchId: inventoryTransfers.toBranchId, status: inventoryTransfers.status, notes: inventoryTransfers.notes, createdAt: inventoryTransfers.createdAt, dispatchedAt: inventoryTransfers.dispatchedAt, receivedAt: inventoryTransfers.receivedAt, lineCount: sql<number>`(select count(*)::int from inventory_transfer_lines l where l.organization_id = ${inventoryTransfers.organizationId} and l.transfer_id = ${inventoryTransfers.id})` }).from(inventoryTransfers).where(where).orderBy(desc(inventoryTransfers.createdAt)).limit(q.limit).offset((q.page - 1) * q.limit),
    db.select({ total: sql<number>`count(*)::int` }).from(inventoryTransfers).where(where),
  ]);
  if (ctx.accessScope === "assigned_branches") {
    const allowed = await db.select({ branchId: membershipBranches.branchId }).from(membershipBranches).where(and(eq(membershipBranches.organizationId, ctx.organizationId), eq(membershipBranches.membershipId, ctx.membershipId)));
    const set = new Set(allowed.map(x => x.branchId));
    const visible = items.filter(x => set.has(x.fromBranchId) && set.has(x.toBranchId));
    return { items: visible, pagination: { page: q.page, limit: q.limit, total: counts[0]?.total ?? 0 } };
  }
  return { items, pagination: { page: q.page, limit: q.limit, total: counts[0]?.total ?? 0 } };
}
export async function getTransfer(ctx: TransferContext, fromBranchId: string, transferId: string) {
  return db.transaction(async tx => { const transfer = await loadTransfer(tx, ctx, fromBranchId, transferId); const lines = await tx.select({ id: inventoryTransferLines.id, productId: inventoryTransferLines.productId, sku: inventoryProducts.sku, productName: inventoryProducts.name, requestedQuantity: inventoryTransferLines.requestedQuantity, dispatchedQuantity: inventoryTransferLines.dispatchedQuantity, receivedQuantity: inventoryTransferLines.receivedQuantity, outstandingQuantity: sql<string>`(${inventoryTransferLines.dispatchedQuantity} - ${inventoryTransferLines.receivedQuantity})::numeric(14,3)::text`, discrepancyReason: inventoryTransferLines.discrepancyReason }).from(inventoryTransferLines).innerJoin(inventoryProducts, and(eq(inventoryProducts.organizationId, inventoryTransferLines.organizationId), eq(inventoryProducts.id, inventoryTransferLines.productId))).where(and(eq(inventoryTransferLines.organizationId, ctx.organizationId), eq(inventoryTransferLines.transferId, transferId))).orderBy(inventoryProducts.name); return { ...transfer, lines }; });
}
async function changeStatus(ctx: TransferContext, fromBranchId: string, transferId: string, from: string, to: string, action: string, stamp: "submitted" | "approved" | "cancelled") {
  return db.transaction(async tx => {
    const t = await loadTransfer(tx, ctx, fromBranchId, transferId, true); if (t.status !== from) {
      throw new TransferError(
        `Only ${from.replaceAll("_", " ")} transfers can be ${stamp}.`,
        409,
        "INVALID_TRANSFER_STATUS",
      );
    } const now = new Date(); const patch: any = { status: to, updatedAt: now }; if (stamp === "submitted") Object.assign(patch, { submittedBy: ctx.userId, submittedAt: now }); if (stamp === "approved") Object.assign(patch, { approvedBy: ctx.userId, approvedAt: now }); if (stamp === "cancelled") Object.assign(patch, { cancelledBy: ctx.userId, cancelledAt: now }); const [updated] = await tx.update(inventoryTransfers).set(patch).where(eq(inventoryTransfers.id, transferId)).returning(); await audit(tx, ctx, action, transferId, { status: to }, { status: from }); return updated;
  });
}
export const submitTransfer = (c: TransferContext, b: string, id: string) => changeStatus(c, b, id, "draft", "submitted", "inventory.transfer.submitted", "submitted");
export const approveTransfer = (c: TransferContext, b: string, id: string) => changeStatus(c, b, id, "submitted", "approved", "inventory.transfer.approved", "approved");
export const cancelTransfer = (c: TransferContext, b: string, id: string) => changeStatus(c, b, id, "draft", "cancelled", "inventory.transfer.cancelled", "cancelled");
export async function dispatchTransfer(ctx: TransferContext, fromBranchId: string, transferId: string) {
  return db.transaction(async tx => {
    const t = await loadTransfer(tx, ctx, fromBranchId, transferId, true); if (t.status !== "approved") throw new TransferError("Only approved transfers can be dispatched.", 409, "TRANSFER_NOT_APPROVED");
    const lines = await tx.select().from(inventoryTransferLines).where(and(eq(inventoryTransferLines.organizationId, ctx.organizationId), eq(inventoryTransferLines.transferId, transferId))).orderBy(inventoryTransferLines.productId);
    for (const line of lines) {
      await tx.insert(inventoryStockBalances).values({ organizationId: ctx.organizationId, branchId: fromBranchId, productId: line.productId, quantityOnHand: "0.000" }).onConflictDoNothing({ target: [inventoryStockBalances.organizationId, inventoryStockBalances.branchId, inventoryStockBalances.productId] });
      const [balance] = await tx.select().from(inventoryStockBalances).where(and(eq(inventoryStockBalances.organizationId, ctx.organizationId), eq(inventoryStockBalances.branchId, fromBranchId), eq(inventoryStockBalances.productId, line.productId))).for("update").limit(1);
      const before = Number(balance.quantityOnHand), qty = Number(line.requestedQuantity); if (before < qty) throw new TransferError(`Insufficient stock for product ${line.productId}. Available: ${before.toFixed(3)}; requested: ${qty.toFixed(3)}.`, 409, "INSUFFICIENT_STOCK");
      const after = Number((before - qty).toFixed(3)); await tx.update(inventoryStockBalances).set({ quantityOnHand: after.toFixed(3), updatedAt: new Date() }).where(eq(inventoryStockBalances.id, balance.id));
      await tx.update(inventoryTransferLines).set({ dispatchedQuantity: qty.toFixed(3), updatedAt: new Date() }).where(eq(inventoryTransferLines.id, line.id));
      await tx.insert(inventoryStockMovements).values({ organizationId: ctx.organizationId, branchId: fromBranchId, productId: line.productId, movementType: "transfer_out", quantityChange: (-qty).toFixed(3), quantityBefore: before.toFixed(3), quantityAfter: after.toFixed(3), reason: `Transfer ${t.transferNumber} dispatched`, referenceType: "inventory_transfer", referenceId: transferId, createdBy: ctx.userId });
    }
    const now = new Date(); const [updated] = await tx.update(inventoryTransfers).set({ status: "dispatched", dispatchedBy: ctx.userId, dispatchedAt: now, updatedAt: now }).where(eq(inventoryTransfers.id, transferId)).returning(); await audit(tx, ctx, "inventory.transfer.dispatched", transferId, { status: "dispatched", lineCount: lines.length }); return updated;
  });
}
export async function receiveTransfer(ctx: TransferContext, fromBranchId: string, transferId: string, input: { items: { lineId: string; quantityReceived: number; discrepancyReason?: string }[] }) {
  return db.transaction(async tx => {
    const t = await loadTransfer(tx, ctx, fromBranchId, transferId, true); if (!["dispatched", "partially_received"].includes(t.status)) throw new TransferError("Only dispatched transfers can be received.", 409, "TRANSFER_NOT_RECEIVABLE");
    const all = await tx.select().from(inventoryTransferLines).where(and(eq(inventoryTransferLines.organizationId, ctx.organizationId), eq(inventoryTransferLines.transferId, transferId))).for("update");
    const byId = new Map(all.map(x => [x.id, x]));
    for (const item of input.items) {
      const line = byId.get(item.lineId); if (!line) throw new TransferError("A receipt line does not belong to this transfer.", 400, "INVALID_TRANSFER_LINE");
      const outstanding = Number(line.dispatchedQuantity) - Number(line.receivedQuantity); if (item.quantityReceived > outstanding) throw new TransferError("Received quantity cannot exceed the outstanding dispatched quantity.", 400, "RECEIPT_EXCEEDS_OUTSTANDING");
      if (item.quantityReceived === 0 && !item.discrepancyReason) throw new TransferError("Provide a discrepancy reason when recording zero received quantity.", 400, "DISCREPANCY_REASON_REQUIRED");
      if (item.quantityReceived > 0) {
        await tx.insert(inventoryStockBalances).values({ organizationId: ctx.organizationId, branchId: t.toBranchId, productId: line.productId, quantityOnHand: "0.000" }).onConflictDoNothing({ target: [inventoryStockBalances.organizationId, inventoryStockBalances.branchId, inventoryStockBalances.productId] });
        const [balance] = await tx.select().from(inventoryStockBalances).where(and(eq(inventoryStockBalances.organizationId, ctx.organizationId), eq(inventoryStockBalances.branchId, t.toBranchId), eq(inventoryStockBalances.productId, line.productId))).for("update").limit(1);
        const before = Number(balance.quantityOnHand), after = Number((before + item.quantityReceived).toFixed(3)); await tx.update(inventoryStockBalances).set({ quantityOnHand: after.toFixed(3), updatedAt: new Date() }).where(eq(inventoryStockBalances.id, balance.id));
        await tx.insert(inventoryStockMovements).values({ organizationId: ctx.organizationId, branchId: t.toBranchId, productId: line.productId, movementType: "transfer_in", quantityChange: item.quantityReceived.toFixed(3), quantityBefore: before.toFixed(3), quantityAfter: after.toFixed(3), reason: `Transfer ${t.transferNumber} received`, referenceType: "inventory_transfer", referenceId: transferId, createdBy: ctx.userId });
      }
      const received = Number((Number(line.receivedQuantity) + item.quantityReceived).toFixed(3)); await tx.update(inventoryTransferLines).set({ receivedQuantity: received.toFixed(3), discrepancyReason: item.discrepancyReason || line.discrepancyReason, updatedAt: new Date() }).where(eq(inventoryTransferLines.id, line.id));
    }
    const refreshed = await tx.select().from(inventoryTransferLines).where(and(eq(inventoryTransferLines.organizationId, ctx.organizationId), eq(inventoryTransferLines.transferId, transferId)));
    const complete = refreshed.every(x => Number(x.receivedQuantity) === Number(x.dispatchedQuantity)); const now = new Date(); const status = complete ? "received" : "partially_received";
    const [updated] = await tx.update(inventoryTransfers).set({ status, receivedBy: complete ? ctx.userId : t.receivedBy, receivedAt: complete ? now : t.receivedAt, updatedAt: now }).where(eq(inventoryTransfers.id, transferId)).returning();
    await audit(tx, ctx, "inventory.transfer.received", transferId, { status, receiptItems: input.items, complete }); return { transfer: updated, complete };
  });
}
