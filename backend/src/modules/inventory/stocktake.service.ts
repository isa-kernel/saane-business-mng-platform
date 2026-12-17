import { randomBytes } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db/client";
import {
  auditLogs, branches, inventoryProducts, inventoryStockBalances,
  inventoryStockMovements, inventoryStocktakeLines, inventoryStocktakes, modules,
} from "../../db/schema";

export class StocktakeError extends Error {
  constructor(message: string, public readonly statusCode: number, public readonly code: string) {
    super(message);
    this.name = "StocktakeError";
  }
}

export interface StocktakeContext {
  organizationId: string;
  userId: string;
  ipAddress: string | null;
  userAgent: string | null;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function audit(
  tx: Tx,
  context: StocktakeContext,
  action: string,
  entityType: string,
  entityId: string,
  newValues: unknown,
  previousValues?: unknown,
  branchId?: string,
) {
  const [inventoryModule] = await tx.select({ id: modules.id })
    .from(modules).where(eq(modules.key, "inventory")).limit(1);
  await tx.insert(auditLogs).values({
    organizationId: context.organizationId,
    userId: context.userId,
    branchId: branchId ?? null,
    moduleId: inventoryModule?.id ?? null,
    action,
    entityType,
    entityId,
    newValues: newValues as object,
    previousValues: previousValues as object | undefined,
    metadata: { source: "inventory_stocktake" },
    outcome: "success",
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

function makeStocktakeNumber() {
  const date = new Date();
  const day = [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("");
  return `STK-${day}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

export async function createStocktake(
  context: StocktakeContext,
  branchId: string,
  input: { notes?: string; items: { productId: string; countedQuantity: number }[] },
) {
  return db.transaction(async (tx) => {
    const [branch] = await tx.select({ id: branches.id })
      .from(branches)
      .where(and(
        eq(branches.id, branchId),
        eq(branches.organizationId, context.organizationId),
        eq(branches.status, "active"),
      )).limit(1);
    if (!branch) throw new StocktakeError("Active branch not found.", 404, "BRANCH_NOT_FOUND");

    const productIds = input.items.map((item) => item.productId);
    const products = await tx.select({
      id: inventoryProducts.id,
      name: inventoryProducts.name,
      sku: inventoryProducts.sku,
    }).from(inventoryProducts).where(and(
      eq(inventoryProducts.organizationId, context.organizationId),
      eq(inventoryProducts.isActive, true),
      eq(inventoryProducts.trackInventory, true),
      inArray(inventoryProducts.id, productIds),
    ));
    if (products.length !== productIds.length) {
      throw new StocktakeError("Every stocktake product must be active, track inventory, and belong to this organization.", 400, "INVALID_STOCKTAKE_PRODUCTS");
    }

    const balances = await tx.select({
      productId: inventoryStockBalances.productId,
      quantityOnHand: inventoryStockBalances.quantityOnHand,
    }).from(inventoryStockBalances).where(and(
      eq(inventoryStockBalances.organizationId, context.organizationId),
      eq(inventoryStockBalances.branchId, branchId),
      inArray(inventoryStockBalances.productId, productIds),
    ));
    const quantityByProduct = new Map(balances.map((balance) => [balance.productId, balance.quantityOnHand]));

    const stocktakeNumber = makeStocktakeNumber();
    const [stocktake] = await tx.insert(inventoryStocktakes).values({
      organizationId: context.organizationId,
      branchId,
      stocktakeNumber,
      status: "draft",
      notes: input.notes || null,
      createdBy: context.userId,
    }).returning();

    await tx.insert(inventoryStocktakeLines).values(input.items.map((item) => ({
      organizationId: context.organizationId,
      stocktakeId: stocktake.id,
      productId: item.productId,
      systemQuantity: quantityByProduct.get(item.productId) ?? "0.000",
      countedQuantity: item.countedQuantity.toFixed(3),
    })));

    await audit(tx, context, "inventory.stocktake.created", "inventory_stocktake", stocktake.id, {
      stocktakeNumber,
      branchId,
      lineCount: input.items.length,
      notes: input.notes ?? null,
    }, undefined, branchId);

    return stocktake;
  });
}

export async function listStocktakes(
  organizationId: string,
  branchId: string,
  query: { status?: "draft" | "posted"; page: number; limit: number },
) {
  const filters = [
    eq(inventoryStocktakes.organizationId, organizationId),
    eq(inventoryStocktakes.branchId, branchId),
  ];
  if (query.status) filters.push(eq(inventoryStocktakes.status, query.status));
  const where = and(...filters);
  const [items, count] = await Promise.all([
    db.select({
      id: inventoryStocktakes.id,
      stocktakeNumber: inventoryStocktakes.stocktakeNumber,
      status: inventoryStocktakes.status,
      notes: inventoryStocktakes.notes,
      createdBy: inventoryStocktakes.createdBy,
      postedBy: inventoryStocktakes.postedBy,
      postedAt: inventoryStocktakes.postedAt,
      createdAt: inventoryStocktakes.createdAt,
      updatedAt: inventoryStocktakes.updatedAt,
      lineCount: sql<number>`(
        select count(*)::int from inventory_stocktake_lines l
        where l.organization_id = ${inventoryStocktakes.organizationId}
          and l.stocktake_id = ${inventoryStocktakes.id}
      )`,
    }).from(inventoryStocktakes).where(where)
      .orderBy(desc(inventoryStocktakes.createdAt))
      .limit(query.limit).offset((query.page - 1) * query.limit),
    db.select({ total: sql<number>`count(*)::int` })
      .from(inventoryStocktakes).where(where),
  ]);
  return { items, pagination: { page: query.page, limit: query.limit, total: count[0]?.total ?? 0 } };
}

export async function getStocktake(organizationId: string, branchId: string, stocktakeId: string) {
  const [stocktake] = await db.select().from(inventoryStocktakes).where(and(
    eq(inventoryStocktakes.id, stocktakeId),
    eq(inventoryStocktakes.organizationId, organizationId),
    eq(inventoryStocktakes.branchId, branchId),
  )).limit(1);
  if (!stocktake) throw new StocktakeError("Stocktake not found.", 404, "STOCKTAKE_NOT_FOUND");

  const lines = await db.select({
    id: inventoryStocktakeLines.id,
    productId: inventoryStocktakeLines.productId,
    sku: inventoryProducts.sku,
    productName: inventoryProducts.name,
    systemQuantity: inventoryStocktakeLines.systemQuantity,
    countedQuantity: inventoryStocktakeLines.countedQuantity,
    variance: sql<string>`(${inventoryStocktakeLines.countedQuantity} - ${inventoryStocktakeLines.systemQuantity})::numeric(14,3)::text`,
    updatedAt: inventoryStocktakeLines.updatedAt,
  }).from(inventoryStocktakeLines)
    .innerJoin(inventoryProducts, and(
      eq(inventoryProducts.organizationId, inventoryStocktakeLines.organizationId),
      eq(inventoryProducts.id, inventoryStocktakeLines.productId),
    )).where(and(
      eq(inventoryStocktakeLines.organizationId, organizationId),
      eq(inventoryStocktakeLines.stocktakeId, stocktakeId),
    )).orderBy(inventoryProducts.name);

  return { ...stocktake, lines };
}

export async function updateStocktakeLine(
  context: StocktakeContext,
  branchId: string,
  stocktakeId: string,
  lineId: string,
  countedQuantity: number,
) {
  return db.transaction(async (tx) => {
    const [stocktake] = await tx.select().from(inventoryStocktakes).where(and(
      eq(inventoryStocktakes.id, stocktakeId),
      eq(inventoryStocktakes.organizationId, context.organizationId),
      eq(inventoryStocktakes.branchId, branchId),
    )).for("update").limit(1);
    if (!stocktake) throw new StocktakeError("Stocktake not found.", 404, "STOCKTAKE_NOT_FOUND");
    if (stocktake.status !== "draft") throw new StocktakeError("Only draft stocktakes can be edited.", 409, "STOCKTAKE_NOT_EDITABLE");

    const [line] = await tx.select().from(inventoryStocktakeLines).where(and(
      eq(inventoryStocktakeLines.id, lineId),
      eq(inventoryStocktakeLines.organizationId, context.organizationId),
      eq(inventoryStocktakeLines.stocktakeId, stocktakeId),
    )).limit(1);
    if (!line) throw new StocktakeError("Stocktake line not found.", 404, "STOCKTAKE_LINE_NOT_FOUND");

    const [updated] = await tx.update(inventoryStocktakeLines).set({
      countedQuantity: countedQuantity.toFixed(3),
      updatedAt: new Date(),
    }).where(eq(inventoryStocktakeLines.id, lineId)).returning();

    await audit(tx, context, "inventory.stocktake.line_updated", "inventory_stocktake_line", lineId, {
      countedQuantity,
    }, { countedQuantity: line.countedQuantity }, branchId);
    return updated;
  });
}

export async function postStocktake(
  context: StocktakeContext,
  branchId: string,
  stocktakeId: string,
) {
  return db.transaction(async (tx) => {
    const [stocktake] = await tx.select().from(inventoryStocktakes).where(and(
      eq(inventoryStocktakes.id, stocktakeId),
      eq(inventoryStocktakes.organizationId, context.organizationId),
      eq(inventoryStocktakes.branchId, branchId),
    )).for("update").limit(1);
    if (!stocktake) throw new StocktakeError("Stocktake not found.", 404, "STOCKTAKE_NOT_FOUND");
    if (stocktake.status !== "draft") throw new StocktakeError("This stocktake has already been posted.", 409, "STOCKTAKE_ALREADY_POSTED");

    const lines = await tx.select().from(inventoryStocktakeLines).where(and(
      eq(inventoryStocktakeLines.organizationId, context.organizationId),
      eq(inventoryStocktakeLines.stocktakeId, stocktakeId),
    )).orderBy(inventoryStocktakeLines.productId);
    if (lines.length === 0) throw new StocktakeError("A stocktake must contain at least one product.", 400, "EMPTY_STOCKTAKE");

    const variances: { productId: string; before: number; counted: number; variance: number }[] = [];

    for (const line of lines) {
      await tx.insert(inventoryStockBalances).values({
        organizationId: context.organizationId,
        branchId,
        productId: line.productId,
        quantityOnHand: "0.000",
      }).onConflictDoNothing({
        target: [
          inventoryStockBalances.organizationId,
          inventoryStockBalances.branchId,
          inventoryStockBalances.productId,
        ],
      });

      const [balance] = await tx.select().from(inventoryStockBalances).where(and(
        eq(inventoryStockBalances.organizationId, context.organizationId),
        eq(inventoryStockBalances.branchId, branchId),
        eq(inventoryStockBalances.productId, line.productId),
      )).for("update").limit(1);
      if (!balance) throw new StocktakeError("A stock balance could not be loaded.", 500, "STOCK_BALANCE_ERROR");

      const current = Number(balance.quantityOnHand);
      const snapshot = Number(line.systemQuantity);
      if (Math.round(current * 1000) !== Math.round(snapshot * 1000)) {
        throw new StocktakeError(
          "Stock changed after this count began. Create a new stocktake using the latest stock balances.",
          409,
          "STOCK_CHANGED_DURING_COUNT",
        );
      }

      const counted = Number(line.countedQuantity);
      const variance = Number((counted - current).toFixed(3));
      variances.push({ productId: line.productId, before: current, counted, variance });

      if (variance !== 0) {
        const [updatedBalance] = await tx.update(inventoryStockBalances).set({
          quantityOnHand: counted.toFixed(3),
          updatedAt: new Date(),
        }).where(eq(inventoryStockBalances.id, balance.id)).returning();

        await tx.insert(inventoryStockMovements).values({
          organizationId: context.organizationId,
          branchId,
          productId: line.productId,
          movementType: "stocktake_adjustment",
          quantityChange: variance.toFixed(3),
          quantityBefore: current.toFixed(3),
          quantityAfter: counted.toFixed(3),
          reason: `Physical stocktake ${stocktake.stocktakeNumber}`,
          referenceType: "stocktake",
          referenceId: stocktake.id,
          createdBy: context.userId,
        });
        await audit(tx, context, "inventory.stocktake.variance_posted", "inventory_stock_balance",
          updatedBalance.id, { stocktakeId, productId: line.productId, variance, quantityAfter: counted },
          { quantityOnHand: current }, branchId);
      }
    }

    const [posted] = await tx.update(inventoryStocktakes).set({
      status: "posted",
      postedBy: context.userId,
      postedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(inventoryStocktakes.id, stocktakeId)).returning();

    await audit(tx, context, "inventory.stocktake.posted", "inventory_stocktake", stocktakeId, {
      stocktakeNumber: stocktake.stocktakeNumber,
      lineCount: lines.length,
      varianceCount: variances.filter((item) => item.variance !== 0).length,
      variances,
    }, { status: "draft" }, branchId);

    return { stocktake: posted, variances };
  });
}
