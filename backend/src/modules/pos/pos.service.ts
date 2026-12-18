import { randomBytes } from "node:crypto";
import { and, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { db } from "../../db/client";
import {
  auditLogs, inventoryProducts, inventoryStockBalances, inventoryStockMovements,
  inventoryUnits, modules, organizations, branches, users, posCashMovements, posRegisterSessions, posReturnLines, posReturns,
  posSaleLines, posSalePayments, posSales, posReceiptSettings,
} from "../../db/schema";

export class PosError extends Error {
  constructor(message: string, public readonly statusCode: number, public readonly code: string) {
    super(message); this.name = "PosError";
  }
}
export interface PosContext {
  organizationId: string; userId: string; defaultCurrency: string; ipAddress: string | null; userAgent: string | null;
}
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function code(prefix: string) {
  const d = new Date();
  return `${prefix}-${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}-${randomBytes(4).toString("hex").toUpperCase()}`;
}
function money(value: number) { return Number(value.toFixed(2)); }

async function audit(tx: Tx, c: PosContext, action: string, entityType: string, entityId: string, values: unknown, branchId: string, previous?: unknown) {
  const [mod] = await tx.select({ id: modules.id }).from(modules).where(eq(modules.key, "pos")).limit(1);
  await tx.insert(auditLogs).values({
    organizationId: c.organizationId, userId: c.userId, branchId, moduleId: mod?.id ?? null,
    action, entityType, entityId, newValues: values as object,
    previousValues: previous as object | undefined, metadata: { source: "pos" },
    outcome: "success", ipAddress: c.ipAddress, userAgent: c.userAgent,
  });
}
async function assertBranch(tx: any, organizationId: string, branchId: string) {
  const [branch] = await tx.select({ id: branches.id }).from(branches).where(and(
    eq(branches.id, branchId), eq(branches.organizationId, organizationId), eq(branches.status, "active"),
  )).limit(1);
  if (!branch) throw new PosError("An active branch in this organization was not found.", 404, "BRANCH_NOT_FOUND");
}
async function openSession(tx: Tx, c: PosContext, branchId: string, sessionId: string, lock = false) {
  const q = tx.select().from(posRegisterSessions).where(and(
    eq(posRegisterSessions.id, sessionId), eq(posRegisterSessions.organizationId, c.organizationId),
    eq(posRegisterSessions.branchId, branchId), eq(posRegisterSessions.cashierId, c.userId),
  ));
  const [session] = await (lock ? q.for("update") : q).limit(1);
  if (!session) throw new PosError("Register session not found.", 404, "REGISTER_SESSION_NOT_FOUND");
  if (session.status !== "open") throw new PosError("This register session is closed.", 409, "REGISTER_SESSION_CLOSED");
  return session;
}
async function writeCashMovement(tx: Tx, c: PosContext, branchId: string, sessionId: string, movementType: "cash_in" | "cash_out", amount: number, reason: string, referenceType?: string, referenceId?: string) {
  if (amount <= 0) return;
  await tx.insert(posCashMovements).values({
    organizationId: c.organizationId, branchId, registerSessionId: sessionId,
    movementType, amount: amount.toFixed(2), reason, referenceType: referenceType ?? null,
    referenceId: referenceId ?? null, createdBy: c.userId,
  });
}
export async function openRegister(c: PosContext, branchId: string, input: { openingFloat: number; openingNote?: string }) {
  return db.transaction(async (tx) => {
    await assertBranch(tx, c.organizationId, branchId);
    const [existing] = await tx.select({ id: posRegisterSessions.id }).from(posRegisterSessions).where(and(
      eq(posRegisterSessions.organizationId, c.organizationId), eq(posRegisterSessions.branchId, branchId),
      eq(posRegisterSessions.cashierId, c.userId), eq(posRegisterSessions.status, "open"),
    )).limit(1);
    if (existing) throw new PosError("You already have an open register session at this branch.", 409, "REGISTER_ALREADY_OPEN");
    const [session] = await tx.insert(posRegisterSessions).values({
      organizationId: c.organizationId, branchId, cashierId: c.userId,
      openingFloat: input.openingFloat.toFixed(2), openingNote: input.openingNote ?? null,
    }).returning();
    await audit(tx, c, "pos.register.opened", "pos_register_session", session.id, { openingFloat: input.openingFloat }, branchId);
    return session;
  });
}
export async function getCurrentRegister(c: PosContext, branchId: string) {
  await assertBranch(db, c.organizationId, branchId);
  const [session] = await db.select().from(posRegisterSessions).where(and(
    eq(posRegisterSessions.organizationId, c.organizationId), eq(posRegisterSessions.branchId, branchId),
    eq(posRegisterSessions.cashierId, c.userId), eq(posRegisterSessions.status, "open"),
  )).limit(1);
  return session ?? null;
}
async function expectedCash(tx: Tx, c: PosContext, sessionId: string, openingFloat: string) {
  const [totals] = await tx.select({
    cashIn: sql<string>`coalesce(sum(case when ${posCashMovements.movementType} = 'cash_in' then ${posCashMovements.amount} else 0 end),0)::numeric(14,2)::text`,
    cashOut: sql<string>`coalesce(sum(case when ${posCashMovements.movementType} = 'cash_out' then ${posCashMovements.amount} else 0 end),0)::numeric(14,2)::text`,
  }).from(posCashMovements).where(and(
    eq(posCashMovements.organizationId, c.organizationId), eq(posCashMovements.registerSessionId, sessionId),
  ));
  return money(Number(openingFloat) + Number(totals.cashIn) - Number(totals.cashOut));
}
export async function closeRegister(c: PosContext, branchId: string, sessionId: string, input: { countedCash: number; closingNote?: string }) {
  return db.transaction(async (tx) => {
    const session = await openSession(tx, c, branchId, sessionId, true);
    const expected = await expectedCash(tx, c, sessionId, session.openingFloat);
    const difference = money(input.countedCash - expected);
    const [closed] = await tx.update(posRegisterSessions).set({
      status: "closed", expectedCash: expected.toFixed(2), countedCash: input.countedCash.toFixed(2),
      cashDifference: difference.toFixed(2), closingNote: input.closingNote ?? null,
      closedAt: new Date(), closedBy: c.userId, updatedAt: new Date(),
    }).where(eq(posRegisterSessions.id, sessionId)).returning();
    await audit(tx, c, "pos.register.closed", "pos_register_session", sessionId, {
      expectedCash: expected, countedCash: input.countedCash, cashDifference: difference,
    }, branchId, { status: "open" });
    return closed;
  });
}
export async function createCashMovement(c: PosContext, branchId: string, sessionId: string, input: { movementType: "cash_in" | "cash_out"; amount: number; reason: string }) {
  return db.transaction(async (tx) => {
    await openSession(tx, c, branchId, sessionId, true);
    await writeCashMovement(tx, c, branchId, sessionId, input.movementType, input.amount, input.reason);
    await audit(tx, c, `pos.cash.${input.movementType}`, "pos_register_session", sessionId, input, branchId);
    return { recorded: true };
  });
}
export async function searchProducts(organizationId: string, branchId: string, q: string | undefined, limit: number) {
  await assertBranch(db, organizationId, branchId);
  const filters = [eq(inventoryProducts.organizationId, organizationId), eq(inventoryProducts.isActive, true)];
  if (q) filters.push(sql`(${ilike(inventoryProducts.name, `%${q}%`)} or ${ilike(inventoryProducts.sku, `%${q}%`)} or ${ilike(inventoryProducts.barcode, `%${q}%`)})` as any);
  return db.select({
    id: inventoryProducts.id, sku: inventoryProducts.sku, barcode: inventoryProducts.barcode,
    name: inventoryProducts.name, unitId: inventoryProducts.unitId, unitAbbreviation: inventoryUnits.abbreviation,
    sellingPrice: inventoryProducts.sellingPrice, trackInventory: inventoryProducts.trackInventory,
    quantityAvailable: sql<string>`coalesce(${inventoryStockBalances.quantityOnHand},0)::numeric(14,3)::text`,
  }).from(inventoryProducts)
    .innerJoin(inventoryUnits, and(eq(inventoryUnits.organizationId, inventoryProducts.organizationId), eq(inventoryUnits.id, inventoryProducts.unitId)))
    .leftJoin(inventoryStockBalances, and(
      eq(inventoryStockBalances.organizationId, organizationId), eq(inventoryStockBalances.branchId, branchId),
      eq(inventoryStockBalances.productId, inventoryProducts.id),
    )).where(and(...filters)).orderBy(inventoryProducts.name).limit(limit);
}
export async function checkout(c: PosContext, branchId: string, input: {
  registerSessionId: string; customerName?: string; customerPhone?: string; customerEmail?: string; notes?: string;
  items: { productId: string; quantity: number; discountAmount: number }[];
  payments: { method: "cash" | "mpesa" | "card" | "other"; amount: number; reference?: string }[];
}) {
  return db.transaction(async (tx) => {
    await assertBranch(tx, c.organizationId, branchId);
    const session = await openSession(tx, c, branchId, input.registerSessionId, true);
    const productIds = input.items.map((i) => i.productId);
    if (new Set(productIds).size !== productIds.length) throw new PosError("Each product must appear only once in the checkout.", 400, "DUPLICATE_SALE_PRODUCT");
    const products = await tx.select({
      id: inventoryProducts.id, sku: inventoryProducts.sku, name: inventoryProducts.name,
      costPrice: inventoryProducts.costPrice, sellingPrice: inventoryProducts.sellingPrice,
      trackInventory: inventoryProducts.trackInventory, unitAbbreviation: inventoryUnits.abbreviation,
    }).from(inventoryProducts).innerJoin(inventoryUnits, and(
      eq(inventoryUnits.organizationId, inventoryProducts.organizationId), eq(inventoryUnits.id, inventoryProducts.unitId),
    )).where(and(
      eq(inventoryProducts.organizationId, c.organizationId), eq(inventoryProducts.isActive, true),
      inArray(inventoryProducts.id, productIds),
    ));
    if (products.length !== productIds.length) throw new PosError("One or more products are unavailable.", 400, "INVALID_SALE_PRODUCTS");
    const productMap = new Map(products.map((p) => [p.id, p]));
    const lineData = input.items.map((item) => {
      const p = productMap.get(item.productId)!;
      const base = money(Number(p.sellingPrice) * item.quantity);
      if (item.discountAmount > base) throw new PosError(`Discount exceeds the line amount for ${p.name}.`, 400, "INVALID_LINE_DISCOUNT");
      return {
        product: p, quantity: item.quantity, base, discount: item.discountAmount,
        lineTotal: money(base - item.discountAmount),
      };
    });
    const subtotal = money(lineData.reduce((sum, x) => sum + x.base, 0));
    const discountTotal = money(lineData.reduce((sum, x) => sum + x.discount, 0));
    const total = money(subtotal - discountTotal);
    if (total <= 0) throw new PosError("The sale total must be greater than zero.", 400, "INVALID_SALE_TOTAL");
    const nonCash = money(input.payments.filter((p) => p.method !== "cash").reduce((sum, p) => sum + p.amount, 0));
    const cashTender = money(input.payments.filter((p) => p.method === "cash").reduce((sum, p) => sum + p.amount, 0));
    if (nonCash > total || nonCash + cashTender < total) throw new PosError("Payment amounts must cover the sale total without overpaying non-cash methods.", 400, "INSUFFICIENT_PAYMENT");
    const cashApplied = money(total - nonCash);
    const changeDue = money(cashTender - cashApplied);
    const [sale] = await tx.insert(posSales).values({
      organizationId: c.organizationId, branchId, registerSessionId: session.id,
      saleNumber: code("SAL"), cashierId: c.userId, currency: c.defaultCurrency,
      customerName: input.customerName ?? null, customerPhone: input.customerPhone ?? null,
      customerEmail: input.customerEmail ?? null, notes: input.notes ?? null,
      subtotal: subtotal.toFixed(2), discountTotal: discountTotal.toFixed(2), taxTotal: "0.00",
      total: total.toFixed(2), returnedTotal: "0.00", changeDue: changeDue.toFixed(2),
    }).returning();
    await tx.insert(posSaleLines).values(lineData.map((line) => ({
      organizationId: c.organizationId, saleId: sale.id, productId: line.product.id,
      sku: line.product.sku, productName: line.product.name, unitAbbreviation: line.product.unitAbbreviation,
      quantity: line.quantity.toFixed(3), unitPrice: Number(line.product.sellingPrice).toFixed(2),
      unitCost: Number(line.product.costPrice).toFixed(2), discountAmount: line.discount.toFixed(2),
      lineTotal: line.lineTotal.toFixed(2),
    })));
    const payments: (typeof posSalePayments.$inferInsert)[] = input.payments.filter((p) => p.method !== "cash" && p.amount > 0).map((p) => ({
      organizationId: c.organizationId, saleId: sale.id, method: p.method,
      amount: p.amount.toFixed(2), reference: p.reference ?? null,
    }));
    if (cashApplied > 0) payments.push({
      organizationId: c.organizationId, saleId: sale.id, method: "cash",
      amount: cashApplied.toFixed(2), reference: input.payments.find((p) => p.method === "cash")?.reference ?? null,
    });
    await tx.insert(posSalePayments).values(payments);
    for (const line of lineData) {
      if (!line.product.trackInventory) continue;
      await tx.insert(inventoryStockBalances).values({
        organizationId: c.organizationId, branchId, productId: line.product.id, quantityOnHand: "0.000",
      }).onConflictDoNothing({ target: [inventoryStockBalances.organizationId, inventoryStockBalances.branchId, inventoryStockBalances.productId] });
      const [balance] = await tx.select().from(inventoryStockBalances).where(and(
        eq(inventoryStockBalances.organizationId, c.organizationId), eq(inventoryStockBalances.branchId, branchId),
        eq(inventoryStockBalances.productId, line.product.id),
      )).for("update").limit(1);
      const before = Number(balance.quantityOnHand);
      if (before < line.quantity) throw new PosError(`Insufficient stock for ${line.product.name}. Available: ${before.toFixed(3)}.`, 409, "INSUFFICIENT_STOCK");
      const after = Number((before - line.quantity).toFixed(3));
      await tx.update(inventoryStockBalances).set({ quantityOnHand: after.toFixed(3), updatedAt: new Date() }).where(eq(inventoryStockBalances.id, balance.id));
      await tx.insert(inventoryStockMovements).values({
        organizationId: c.organizationId, branchId, productId: line.product.id, movementType: "pos_sale",
        quantityChange: (-line.quantity).toFixed(3), quantityBefore: before.toFixed(3), quantityAfter: after.toFixed(3),
        reason: `POS sale ${sale.saleNumber}`, referenceType: "pos_sale", referenceId: sale.id, createdBy: c.userId,
      });
    }
    await writeCashMovement(tx, c, branchId, session.id, "cash_in", cashApplied, `Cash received for ${sale.saleNumber}`, "pos_sale", sale.id);
    await audit(tx, c, "pos.sale.completed", "pos_sale", sale.id, {
      saleNumber: sale.saleNumber, total, discountTotal, itemCount: lineData.length, cashApplied, changeDue,
    }, branchId);
    return { sale, lines: lineData.map((x) => ({ productId: x.product.id, sku: x.product.sku, name: x.product.name, quantity: x.quantity, unitPrice: x.product.sellingPrice, discountAmount: x.discount, lineTotal: x.lineTotal })), payments: payments.map(({ method, amount, reference }) => ({ method, amount, reference })) };
  });
}
export async function listSales(organizationId: string, branchId: string, q: {
  q?: string; status?: "completed" | "partially_returned" | "returned" | "voided";
  from?: string; to?: string; page: number; limit: number;
}) {
  await assertBranch(db, organizationId, branchId);
  const filters = [eq(posSales.organizationId, organizationId), eq(posSales.branchId, branchId)];
  if (q.status) filters.push(eq(posSales.status, q.status));
  if (q.from) filters.push(gte(posSales.completedAt, new Date(q.from)));
  if (q.to) filters.push(lte(posSales.completedAt, new Date(q.to)));
  if (q.q) {
    const term = `%${q.q}%`;
    filters.push(or(
      ilike(posSales.saleNumber, term),
      ilike(posSales.customerName, term),
      ilike(posSales.customerPhone, term),
      ilike(posSales.customerEmail, term),
      sql`exists (
        select 1 from pos_sale_payments p
        where p.organization_id = ${organizationId}
          and p.sale_id = ${posSales.id}
          and p.reference ilike ${term}
      )`,
    )!);
  }
  const where = and(...filters);
  const [items, count] = await Promise.all([
    db.select().from(posSales).where(where).orderBy(desc(posSales.completedAt)).limit(q.limit).offset((q.page - 1) * q.limit),
    db.select({ total: sql<number>`count(*)::int` }).from(posSales).where(where),
  ]);
  return { items, pagination: { page: q.page, limit: q.limit, total: count[0]?.total ?? 0 } };
}
export async function getSale(organizationId: string, branchId: string, saleId: string) {
  const [sale] = await db.select().from(posSales).where(and(
    eq(posSales.id, saleId), eq(posSales.organizationId, organizationId), eq(posSales.branchId, branchId),
  )).limit(1);
  if (!sale) throw new PosError("Sale not found.", 404, "SALE_NOT_FOUND");
  const [lines, payments, returns] = await Promise.all([
    db.select().from(posSaleLines).where(and(eq(posSaleLines.organizationId, organizationId), eq(posSaleLines.saleId, saleId))),
    db.select().from(posSalePayments).where(and(eq(posSalePayments.organizationId, organizationId), eq(posSalePayments.saleId, saleId))),
    db.select().from(posReturns).where(and(eq(posReturns.organizationId, organizationId), eq(posReturns.saleId, saleId))).orderBy(desc(posReturns.createdAt)),
  ]);
  const [[organization], [branch]] = await Promise.all([
    db.select({ name: organizations.name, legalName: organizations.legalName, email: organizations.email, phone: organizations.phone, website: organizations.website, countryCode: organizations.countryCode, defaultCurrency: organizations.defaultCurrency })
      .from(organizations).where(eq(organizations.id, organizationId)).limit(1),
    db.select({ name: branches.name, code: branches.code, email: branches.email, phone: branches.phone, address: branches.address })
      .from(branches).where(and(eq(branches.id, branchId), eq(branches.organizationId, organizationId))).limit(1),
  ]);
  const [cashier] = await db.select({ firstName: users.firstName, lastName: users.lastName, email: users.email })
    .from(users).where(eq(users.id, sale.cashierId)).limit(1);
  const [receiptSettings] = await db.select().from(posReceiptSettings).where(and(
    eq(posReceiptSettings.organizationId, organizationId), eq(posReceiptSettings.branchId, branchId),
  )).limit(1);
  return { ...sale, organization, branch, cashier, receiptSettings: receiptSettings ?? null, lines, payments, returns };
}
export async function voidSale(c: PosContext, branchId: string, saleId: string, reason: string) {
  return db.transaction(async (tx) => {
    const [sale] = await tx.select().from(posSales).where(and(
      eq(posSales.id, saleId), eq(posSales.organizationId, c.organizationId), eq(posSales.branchId, branchId),
    )).for("update").limit(1);
    if (!sale) throw new PosError("Sale not found.", 404, "SALE_NOT_FOUND");
    if (sale.status !== "completed") throw new PosError("Only a completed, non-returned sale can be voided.", 409, "SALE_NOT_VOIDABLE");
    const [existingReturn] = await tx.select({ id: posReturns.id }).from(posReturns).where(and(
      eq(posReturns.organizationId, c.organizationId), eq(posReturns.saleId, saleId), sql`${posReturns.status} <> 'rejected'`,
    )).limit(1);
    if (existingReturn) throw new PosError("A sale with returns cannot be voided; process a return instead.", 409, "SALE_HAS_RETURNS");
    const session = await openSession(tx, c, branchId, sale.registerSessionId, true);
    const payments = await tx.select().from(posSalePayments).where(and(
      eq(posSalePayments.organizationId, c.organizationId), eq(posSalePayments.saleId, saleId),
    ));
    if (payments.some((p) => p.method !== "cash")) throw new PosError("This sale contains non-cash payments. Use the return workflow and record the refund instead of voiding it.", 409, "NON_CASH_SALE_CANNOT_BE_VOIDED");
    const lines = await tx.select().from(posSaleLines).where(and(eq(posSaleLines.organizationId, c.organizationId), eq(posSaleLines.saleId, saleId)));
    for (const line of lines) {
      const [product] = await tx.select({ trackInventory: inventoryProducts.trackInventory }).from(inventoryProducts).where(and(
        eq(inventoryProducts.organizationId, c.organizationId), eq(inventoryProducts.id, line.productId),
      )).limit(1);
      if (!product?.trackInventory) continue;
      const [balance] = await tx.select().from(inventoryStockBalances).where(and(
        eq(inventoryStockBalances.organizationId, c.organizationId), eq(inventoryStockBalances.branchId, branchId),
        eq(inventoryStockBalances.productId, line.productId),
      )).for("update").limit(1);
      if (!balance) throw new PosError("Stock balance is missing while reversing this sale.", 409, "STOCK_BALANCE_MISSING");
      const before = Number(balance.quantityOnHand), qty = Number(line.quantity), after = Number((before + qty).toFixed(3));
      await tx.update(inventoryStockBalances).set({ quantityOnHand: after.toFixed(3), updatedAt: new Date() }).where(eq(inventoryStockBalances.id, balance.id));
      await tx.insert(inventoryStockMovements).values({
        organizationId: c.organizationId, branchId, productId: line.productId, movementType: "pos_void",
        quantityChange: qty.toFixed(3), quantityBefore: before.toFixed(3), quantityAfter: after.toFixed(3),
        reason: `Voided POS sale ${sale.saleNumber}`, referenceType: "pos_sale", referenceId: sale.id, createdBy: c.userId,
      });
    }
    const cashPaid = money(payments.reduce((sum, p) => sum + Number(p.amount), 0));
    await writeCashMovement(tx, c, branchId, session.id, "cash_out", cashPaid, `Cash refund for voided sale ${sale.saleNumber}`, "pos_sale", sale.id);
    await tx.update(posSalePayments).set({ status: "voided" }).where(and(
      eq(posSalePayments.organizationId, c.organizationId), eq(posSalePayments.saleId, saleId),
    ));
    const [updated] = await tx.update(posSales).set({
      status: "voided", voidedAt: new Date(), voidedBy: c.userId, voidReason: reason,
    }).where(eq(posSales.id, saleId)).returning();
    await audit(tx, c, "pos.sale.voided", "pos_sale", sale.id, { reason, cashRefund: cashPaid }, branchId, { status: sale.status });
    return updated;
  });
}
export async function returnSale(c: PosContext, branchId: string, saleId: string, input: {
  registerSessionId: string; reason: string; refundMethod: "cash" | "mpesa" | "card" | "other";
  refundReference?: string; items: { saleLineId: string; quantity: number; restock: boolean }[];
}) {
  return db.transaction(async (tx) => {
    const [sale] = await tx.select().from(posSales).where(and(
      eq(posSales.id, saleId), eq(posSales.organizationId, c.organizationId), eq(posSales.branchId, branchId),
    )).for("update").limit(1);
    if (!sale || sale.status === "voided") throw new PosError("A valid completed sale was not found.", 404, "SALE_NOT_FOUND");
    const session = await openSession(tx, c, branchId, input.registerSessionId, true);
    if (new Set(input.items.map((x) => x.saleLineId)).size !== input.items.length) throw new PosError("Each sale line can appear only once in a return.", 400, "DUPLICATE_RETURN_LINE");
    const refundLines: { lineId: string; productId: string; quantity: number; refund: number; restock: boolean }[] = [];
    for (const item of input.items) {
      const [line] = await tx.select().from(posSaleLines).where(and(
        eq(posSaleLines.id, item.saleLineId), eq(posSaleLines.organizationId, c.organizationId), eq(posSaleLines.saleId, saleId),
      )).for("update").limit(1);
      if (!line) throw new PosError("A return line does not belong to this sale.", 400, "INVALID_RETURN_LINE");
      const remaining = Number(line.quantity) - Number(line.returnedQuantity);
      if (item.quantity > remaining) throw new PosError(`Return quantity exceeds the unreturned quantity for ${line.productName}.`, 409, "RETURN_QUANTITY_EXCEEDED");
      const refund = money((Number(line.lineTotal) / Number(line.quantity)) * item.quantity);
      refundLines.push({ lineId: line.id, productId: line.productId, quantity: item.quantity, refund, restock: item.restock });
    }
    const refundTotal = money(refundLines.reduce((sum, x) => sum + x.refund, 0));
    const [pendingRefunds] = await tx.select({
      amount: sql<string>`coalesce(sum(${posReturns.refundTotal}),0)::text`,
    }).from(posReturns).where(and(
      eq(posReturns.organizationId, c.organizationId), eq(posReturns.saleId, saleId), eq(posReturns.status, "pending"),
    ));
    if (refundTotal <= 0 || Number(sale.returnedTotal) + Number(pendingRefunds.amount) + refundTotal > Number(sale.total)) {
      throw new PosError("The refund exceeds the remaining sale value after pending return requests.", 409, "REFUND_EXCEEDS_SALE");
    }
    const [record] = await tx.insert(posReturns).values({
      organizationId: c.organizationId, branchId, saleId, registerSessionId: session.id,
      returnNumber: code("RET"), status: "pending", reason: input.reason, refundMethod: input.refundMethod,
      refundReference: input.refundReference ?? null, refundTotal: refundTotal.toFixed(2), createdBy: c.userId,
    }).returning();
    for (const line of refundLines) {
      await tx.insert(posReturnLines).values({
        organizationId: c.organizationId, returnId: record.id, saleLineId: line.lineId,
        productId: line.productId, quantity: line.quantity.toFixed(3),
        refundAmount: line.refund.toFixed(2), restocked: line.restock,
      });
      const [saleLine] = await tx.select().from(posSaleLines).where(eq(posSaleLines.id, line.lineId)).limit(1);
      await tx.update(posSaleLines).set({
        returnedQuantity: (Number(saleLine.returnedQuantity) + line.quantity).toFixed(3),
      }).where(eq(posSaleLines.id, line.lineId));
    }
    await audit(tx, c, "pos.sale.return_requested", "pos_return", record.id, {
      returnNumber: record.returnNumber, saleId, refundTotal, refundMethod: input.refundMethod,
      lineCount: refundLines.length,
    }, branchId, { saleStatus: sale.status, returnedTotal: sale.returnedTotal });
    return { return: record, status: "pending_approval", refundTotal, lines: refundLines };
  });
}

export async function decideReturn(c: PosContext, branchId: string, returnId: string, input: {
  decision: "approve" | "reject"; note?: string; registerSessionId?: string;
}) {
  return db.transaction(async (tx) => {
    const [record] = await tx.select().from(posReturns).where(and(
      eq(posReturns.id, returnId), eq(posReturns.organizationId, c.organizationId), eq(posReturns.branchId, branchId),
    )).for("update").limit(1);
    if (!record) throw new PosError("Return request not found.", 404, "RETURN_NOT_FOUND");
    if (record.status !== "pending") throw new PosError("Only pending return requests can be decided.", 409, "RETURN_ALREADY_DECIDED");
    if (record.createdBy === c.userId) throw new PosError("You cannot approve or reject your own return request.", 403, "RETURN_SELF_APPROVAL_BLOCKED");
    const [sale] = await tx.select().from(posSales).where(and(
      eq(posSales.id, record.saleId), eq(posSales.organizationId, c.organizationId), eq(posSales.branchId, branchId),
    )).for("update").limit(1);
    if (!sale) throw new PosError("Related sale was not found.", 404, "SALE_NOT_FOUND");
    const lines = await tx.select().from(posReturnLines).where(and(
      eq(posReturnLines.organizationId, c.organizationId), eq(posReturnLines.returnId, returnId),
    ));
    if (input.decision === "reject") {
      for (const item of lines) {
        const [saleLine] = await tx.select().from(posSaleLines).where(and(
          eq(posSaleLines.organizationId, c.organizationId), eq(posSaleLines.id, item.saleLineId),
        )).for("update").limit(1);
        if (!saleLine || Number(saleLine.returnedQuantity) < Number(item.quantity)) {
          throw new PosError("Reserved return quantities could not be safely released.", 409, "RETURN_RESERVATION_INVALID");
        }
        await tx.update(posSaleLines).set({
          returnedQuantity: (Number(saleLine.returnedQuantity) - Number(item.quantity)).toFixed(3),
        }).where(eq(posSaleLines.id, saleLine.id));
      }
      const [rejected] = await tx.update(posReturns).set({
        status: "rejected", decidedBy: c.userId, decidedAt: new Date(), decisionNote: input.note ?? null,
      }).where(eq(posReturns.id, returnId)).returning();
      await audit(tx, c, "pos.return.rejected", "pos_return", returnId, { note: input.note ?? null }, branchId, { status: "pending" });
      return { return: rejected, sale, lines };
    }

    let cashSession: any = null;
    if (record.refundMethod === "cash") {
      if (!input.registerSessionId) throw new PosError("An open register session is required to approve a cash refund.", 400, "CASH_REGISTER_REQUIRED");
      cashSession = await openSession(tx, c, branchId, input.registerSessionId, true);
    }
    for (const item of lines) {
      if (!item.restocked) continue;
      const [product] = await tx.select({ trackInventory: inventoryProducts.trackInventory }).from(inventoryProducts).where(and(
        eq(inventoryProducts.organizationId, c.organizationId), eq(inventoryProducts.id, item.productId),
      )).limit(1);
      if (!product?.trackInventory) continue;
      await tx.insert(inventoryStockBalances).values({
        organizationId: c.organizationId, branchId, productId: item.productId, quantityOnHand: "0.000",
      }).onConflictDoNothing({ target: [inventoryStockBalances.organizationId, inventoryStockBalances.branchId, inventoryStockBalances.productId] });
      const [balance] = await tx.select().from(inventoryStockBalances).where(and(
        eq(inventoryStockBalances.organizationId, c.organizationId), eq(inventoryStockBalances.branchId, branchId),
        eq(inventoryStockBalances.productId, item.productId),
      )).for("update").limit(1);
      const before = Number(balance.quantityOnHand), qty = Number(item.quantity), after = Number((before + qty).toFixed(3));
      await tx.update(inventoryStockBalances).set({ quantityOnHand: after.toFixed(3), updatedAt: new Date() }).where(eq(inventoryStockBalances.id, balance.id));
      await tx.insert(inventoryStockMovements).values({
        organizationId: c.organizationId, branchId, productId: item.productId, movementType: "pos_return",
        quantityChange: qty.toFixed(3), quantityBefore: before.toFixed(3), quantityAfter: after.toFixed(3),
        reason: `Approved return ${record.returnNumber}`, referenceType: "pos_return", referenceId: record.id, createdBy: c.userId,
      });
    }
    if (cashSession) await writeCashMovement(tx, c, branchId, cashSession.id, "cash_out", Number(record.refundTotal), `Approved cash refund ${record.returnNumber}`, "pos_return", record.id);
    const newReturned = money(Number(sale.returnedTotal) + Number(record.refundTotal));
    const [updatedSale] = await tx.update(posSales).set({
      returnedTotal: newReturned.toFixed(2),
      status: newReturned >= Number(sale.total) ? "returned" : "partially_returned",
    }).where(eq(posSales.id, sale.id)).returning();
    const [approved] = await tx.update(posReturns).set({
      status: "completed", decidedBy: c.userId, decidedAt: new Date(), decisionNote: input.note ?? null,
    }).where(eq(posReturns.id, returnId)).returning();
    await audit(tx, c, "pos.return.approved", "pos_return", returnId, {
      refundTotal: record.refundTotal, refundMethod: record.refundMethod, note: input.note ?? null,
    }, branchId, { status: "pending" });
    return { return: approved, sale: updatedSale, lines };
  });
}

export interface PosReportFilters { from?: string; to?: string; }
function reportDateFilters(organizationId: string, branchId: string, q: PosReportFilters) {
  const filters = [eq(posSales.organizationId, organizationId), eq(posSales.branchId, branchId)];
  if (q.from) filters.push(gte(posSales.completedAt, new Date(q.from)));
  if (q.to) filters.push(lte(posSales.completedAt, new Date(q.to)));
  return filters;
}
export async function getSalesReport(organizationId: string, branchId: string, q: PosReportFilters) {
  await assertBranch(db, organizationId, branchId);
  const filters = reportDateFilters(organizationId, branchId, q);
  const [summary] = await db.select({
    saleCount: sql<number>`count(*) filter (where ${posSales.status} <> 'voided')::int`,
    voidCount: sql<number>`count(*) filter (where ${posSales.status} = 'voided')::int`,
    grossSales: sql<string>`coalesce(sum(${posSales.subtotal}) filter (where ${posSales.status} <> 'voided'),0)::text`,
    discounts: sql<string>`coalesce(sum(${posSales.discountTotal}) filter (where ${posSales.status} <> 'voided'),0)::text`,
    tax: sql<string>`coalesce(sum(${posSales.taxTotal}) filter (where ${posSales.status} <> 'voided'),0)::text`,
    refunds: sql<string>`coalesce(sum(${posSales.returnedTotal}) filter (where ${posSales.status} <> 'voided'),0)::text`,
    netSales: sql<string>`coalesce(sum(${posSales.total} - ${posSales.returnedTotal}) filter (where ${posSales.status} <> 'voided'),0)::text`,
    voidedValue: sql<string>`coalesce(sum(${posSales.total}) filter (where ${posSales.status} = 'voided'),0)::text`,
  }).from(posSales).where(and(...filters));
  return { from: q.from ?? null, to: q.to ?? null, summary };
}
export async function getPaymentReconciliation(organizationId: string, branchId: string, q: PosReportFilters) {
  await assertBranch(db, organizationId, branchId);
  const saleFilters = reportDateFilters(organizationId, branchId, q);
  const [payments] = await db.select({
    cash: sql<string>`coalesce(sum(${posSalePayments.amount}) filter (where ${posSalePayments.method} = 'cash' and ${posSalePayments.status} = 'captured' and ${posSales.status} <> 'voided'),0)::text`,
    mpesa: sql<string>`coalesce(sum(${posSalePayments.amount}) filter (where ${posSalePayments.method} = 'mpesa' and ${posSalePayments.status} = 'captured' and ${posSales.status} <> 'voided'),0)::text`,
    card: sql<string>`coalesce(sum(${posSalePayments.amount}) filter (where ${posSalePayments.method} = 'card' and ${posSalePayments.status} = 'captured' and ${posSales.status} <> 'voided'),0)::text`,
    other: sql<string>`coalesce(sum(${posSalePayments.amount}) filter (where ${posSalePayments.method} = 'other' and ${posSalePayments.status} = 'captured' and ${posSales.status} <> 'voided'),0)::text`,
    voidedPayments: sql<string>`coalesce(sum(${posSalePayments.amount}) filter (where ${posSalePayments.status} = 'voided' or ${posSales.status} = 'voided'),0)::text`,
  }).from(posSalePayments).innerJoin(posSales, and(
    eq(posSales.organizationId, posSalePayments.organizationId), eq(posSales.id, posSalePayments.saleId),
  )).where(and(...saleFilters));
  const [refunds] = await db.select({
    cash: sql<string>`coalesce(sum(${posReturns.refundTotal}) filter (where ${posReturns.refundMethod} = 'cash'),0)::text`,
    mpesa: sql<string>`coalesce(sum(${posReturns.refundTotal}) filter (where ${posReturns.refundMethod} = 'mpesa'),0)::text`,
    card: sql<string>`coalesce(sum(${posReturns.refundTotal}) filter (where ${posReturns.refundMethod} = 'card'),0)::text`,
    other: sql<string>`coalesce(sum(${posReturns.refundTotal}) filter (where ${posReturns.refundMethod} = 'other'),0)::text`,
  }).from(posReturns).where(and(
    eq(posReturns.organizationId, organizationId), eq(posReturns.branchId, branchId), eq(posReturns.status, "completed"),
    ...(q.from ? [gte(posReturns.decidedAt, new Date(q.from))] : []),
    ...(q.to ? [lte(posReturns.decidedAt, new Date(q.to))] : []),
  ));
  return {
    payments, refunds, netByMethod: {
      cash: (Number(payments.cash) - Number(refunds.cash)).toFixed(2),
      mpesa: (Number(payments.mpesa) - Number(refunds.mpesa)).toFixed(2),
      card: (Number(payments.card) - Number(refunds.card)).toFixed(2),
      other: (Number(payments.other) - Number(refunds.other)).toFixed(2),
    }, note: "Internal POS records only; this does not verify transactions with M-Pesa, banks or card processors."
  };
}
export async function getCashierReport(organizationId: string, branchId: string, q: PosReportFilters) {
  await assertBranch(db, organizationId, branchId);
  const filters = reportDateFilters(organizationId, branchId, q);
  const sales = await db.select({
    cashierId: posSales.cashierId,
    firstName: users.firstName, lastName: users.lastName,
    saleCount: sql<number>`count(*) filter (where ${posSales.status} <> 'voided')::int`,
    voidCount: sql<number>`count(*) filter (where ${posSales.status} = 'voided')::int`,
    gross: sql<string>`coalesce(sum(${posSales.total}) filter (where ${posSales.status} <> 'voided'),0)::text`,
    discounts: sql<string>`coalesce(sum(${posSales.discountTotal}) filter (where ${posSales.status} <> 'voided'),0)::text`,
    refunds: sql<string>`coalesce(sum(${posSales.returnedTotal}) filter (where ${posSales.status} <> 'voided'),0)::text`,
    net: sql<string>`coalesce(sum(${posSales.total} - ${posSales.returnedTotal}) filter (where ${posSales.status} <> 'voided'),0)::text`,
  }).from(posSales).innerJoin(users, eq(users.id, posSales.cashierId))
    .where(and(...filters)).groupBy(posSales.cashierId, users.firstName, users.lastName).orderBy(users.firstName, users.lastName);
  const sessions = await db.select({
    cashierId: posRegisterSessions.cashierId,
    sessionCount: sql<number>`count(*)::int`,
    closedSessions: sql<number>`count(*) filter (where ${posRegisterSessions.status} = 'closed')::int`,
    cashDifference: sql<string>`coalesce(sum(${posRegisterSessions.cashDifference}),0)::text`,
  }).from(posRegisterSessions).where(and(
    eq(posRegisterSessions.organizationId, organizationId), eq(posRegisterSessions.branchId, branchId),
    ...(q.from ? [gte(posRegisterSessions.openedAt, new Date(q.from))] : []),
    ...(q.to ? [lte(posRegisterSessions.openedAt, new Date(q.to))] : []),
  )).groupBy(posRegisterSessions.cashierId);
  const sessionMap = new Map(sessions.map((x) => [x.cashierId, x]));
  return sales.map((x) => ({ ...x, sessions: sessionMap.get(x.cashierId) ?? { sessionCount: 0, closedSessions: 0, cashDifference: "0" } }));
}
export async function listReturns(organizationId: string, branchId: string, q: {
  from?: string; to?: string; status?: "pending" | "completed" | "rejected";
  q?: string; page: number; limit: number;
}) {
  await assertBranch(db, organizationId, branchId);
  const filters = [
    eq(posReturns.organizationId, organizationId), eq(posReturns.branchId, branchId),
    ...(q.from ? [gte(posReturns.decidedAt, new Date(q.from))] : []),
    ...(q.to ? [lte(posReturns.decidedAt, new Date(q.to))] : []),
    ...(q.status ? [eq(posReturns.status, q.status)] : []),
    ...(q.q ? [or(
      ilike(posReturns.returnNumber, `%${q.q}%`),
      ilike(posSales.saleNumber, `%${q.q}%`),
    )!] : []),
  ];
  const [items, count] = await Promise.all([
    db.select({ return: posReturns, saleNumber: posSales.saleNumber, cashierFirstName: users.firstName, cashierLastName: users.lastName })
      .from(posReturns).innerJoin(posSales, and(eq(posSales.organizationId, posReturns.organizationId), eq(posSales.id, posReturns.saleId)))
      .innerJoin(users, eq(users.id, posReturns.createdBy)).where(and(...filters))
      .orderBy(desc(posReturns.createdAt)).limit(q.limit).offset((q.page - 1) * q.limit),
    db.select({ total: sql<number>`count(*)::int` }).from(posReturns)
      .innerJoin(posSales, and(eq(posSales.organizationId, posReturns.organizationId), eq(posSales.id, posReturns.saleId)))
      .where(and(...filters)),
  ]);
  return { items, pagination: { page: q.page, limit: q.limit, total: count[0]?.total ?? 0 } };
}


export async function getReceiptSettings(organizationId: string, branchId: string) {
  await assertBranch(db, organizationId, branchId);
  const [settings] = await db.select().from(posReceiptSettings).where(and(
    eq(posReceiptSettings.organizationId, organizationId), eq(posReceiptSettings.branchId, branchId),
  )).limit(1);
  return settings ?? null;
}
export async function saveReceiptSettings(c: PosContext, branchId: string, input: {
  displayName?: string | null; address?: string | null; phone?: string | null; email?: string | null;
  website?: string | null; logoUrl?: string | null; footer?: string | null; showTaxBreakdown: boolean;
}) {
  return db.transaction(async (tx) => {
    await assertBranch(tx, c.organizationId, branchId);
    const [existing] = await tx.select().from(posReceiptSettings).where(and(
      eq(posReceiptSettings.organizationId, c.organizationId), eq(posReceiptSettings.branchId, branchId),
    )).for("update").limit(1);
    const values = {
      displayName: input.displayName ?? null, address: input.address ?? null, phone: input.phone ?? null,
      email: input.email ?? null, website: input.website ?? null, logoUrl: input.logoUrl ?? null,
      footer: input.footer ?? null, showTaxBreakdown: input.showTaxBreakdown,
      updatedBy: c.userId, updatedAt: new Date(),
    };
    const [saved] = existing
      ? await tx.update(posReceiptSettings).set(values).where(eq(posReceiptSettings.id, existing.id)).returning()
      : await tx.insert(posReceiptSettings).values({
          organizationId: c.organizationId, branchId, ...values,
        }).returning();
    await audit(tx, c, "pos.receipt_settings.updated", "pos_receipt_settings", saved.id, values, branchId, existing ?? undefined);
    return saved;
  });
}


export async function listRegisterSessions(organizationId: string, branchId: string, q: {
  from?: string; to?: string; status?: "open" | "closed"; cashierId?: string; page: number; limit: number;
}) {
  await assertBranch(db, organizationId, branchId);
  const filters = [
    eq(posRegisterSessions.organizationId, organizationId),
    eq(posRegisterSessions.branchId, branchId),
    ...(q.from ? [gte(posRegisterSessions.openedAt, new Date(q.from))] : []),
    ...(q.to ? [lte(posRegisterSessions.openedAt, new Date(q.to))] : []),
    ...(q.status ? [eq(posRegisterSessions.status, q.status)] : []),
    ...(q.cashierId ? [eq(posRegisterSessions.cashierId, q.cashierId)] : []),
  ];
  const [items, count] = await Promise.all([
    db.select({
      session: posRegisterSessions,
      cashierFirstName: users.firstName,
      cashierLastName: users.lastName,
      cashierEmail: users.email,
    }).from(posRegisterSessions)
      .innerJoin(users, eq(users.id, posRegisterSessions.cashierId))
      .where(and(...filters))
      .orderBy(desc(posRegisterSessions.openedAt))
      .limit(q.limit).offset((q.page - 1) * q.limit),
    db.select({ total: sql<number>`count(*)::int` })
      .from(posRegisterSessions).where(and(...filters)),
  ]);
  return { items, pagination: { page: q.page, limit: q.limit, total: count[0]?.total ?? 0 } };
}

export async function getRegisterSessionDetail(organizationId: string, branchId: string, sessionId: string) {
  await assertBranch(db, organizationId, branchId);
  const [session] = await db.select({
    session: posRegisterSessions,
    cashierFirstName: users.firstName,
    cashierLastName: users.lastName,
    cashierEmail: users.email,
  }).from(posRegisterSessions)
    .innerJoin(users, eq(users.id, posRegisterSessions.cashierId))
    .where(and(
      eq(posRegisterSessions.id, sessionId),
      eq(posRegisterSessions.organizationId, organizationId),
      eq(posRegisterSessions.branchId, branchId),
    )).limit(1);
  if (!session) throw new PosError("Register session not found.", 404, "REGISTER_SESSION_NOT_FOUND");

  const [movements, sales] = await Promise.all([
    db.select().from(posCashMovements).where(and(
      eq(posCashMovements.organizationId, organizationId),
      eq(posCashMovements.branchId, branchId),
      eq(posCashMovements.registerSessionId, sessionId),
    )).orderBy(posCashMovements.createdAt),
    db.select({
      sale: posSales,
      cashierFirstName: users.firstName,
      cashierLastName: users.lastName,
    }).from(posSales).innerJoin(users, eq(users.id, posSales.cashierId))
      .where(and(
        eq(posSales.organizationId, organizationId),
        eq(posSales.branchId, branchId),
        eq(posSales.registerSessionId, sessionId),
      )).orderBy(posSales.completedAt),
  ]);

  const cashIn = movements.filter((m) => m.movementType === "cash_in")
    .reduce((sum, m) => sum + Number(m.amount), 0);
  const cashOut = movements.filter((m) => m.movementType === "cash_out")
    .reduce((sum, m) => sum + Number(m.amount), 0);
  const expected = money(Number(session.session.openingFloat) + cashIn - cashOut);
  return {
    ...session,
    reconciliation: {
      openingFloat: session.session.openingFloat,
      cashIn: money(cashIn).toFixed(2),
      cashOut: money(cashOut).toFixed(2),
      expectedCash: expected.toFixed(2),
      countedCash: session.session.countedCash,
      cashDifference: session.session.cashDifference,
      isClosed: session.session.status === "closed",
    },
    movements,
    sales,
  };
}
