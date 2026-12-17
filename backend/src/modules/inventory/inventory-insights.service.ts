
import { and, desc, eq, ilike, gte, lte, sql } from "drizzle-orm";
import { db } from "../../db/client";
import {
  auditLogs, branches, inventoryBranchReorderLevels, inventoryProducts,
  inventoryStockBalances, inventoryStockMovements, inventoryUnits, modules,
} from "../../db/schema";
import type { InventoryContext } from "./inventory.service";
import { InventoryError } from "./inventory.service";

type Query = { search?: string; page: number; limit: number };

async function assertBranch(organizationId: string, branchId: string) {
  const [branch] = await db.select({ id: branches.id }).from(branches).where(and(
    eq(branches.id, branchId), eq(branches.organizationId, organizationId), eq(branches.status, "active"),
  )).limit(1);
  if (!branch) throw new InventoryError("Active branch not found.", 404, "BRANCH_NOT_FOUND");
}

async function writeAudit(ctx: InventoryContext, action: string, entityId: string, branchId: string, previous: unknown, next: unknown) {
  const [module] = await db.select({ id: modules.id }).from(modules).where(eq(modules.key, "inventory")).limit(1);
  await db.insert(auditLogs).values({
    organizationId: ctx.organizationId, userId: ctx.userId, branchId, moduleId: module?.id ?? null,
    action, entityType: "inventory_branch_reorder_level", entityId,
    previousValues: previous as object, newValues: next as object,
    metadata: { source: "inventory" }, outcome: "success", ipAddress: ctx.ipAddress, userAgent: ctx.userAgent,
  });
}

const reorderExpr = sql`coalesce(${inventoryBranchReorderLevels.reorderLevel}, ${inventoryProducts.reorderLevel})`;

export async function listLowStock(organizationId: string, branchId: string, query: Query) {
  await assertBranch(organizationId, branchId);
  const filters = [
    eq(inventoryProducts.organizationId, organizationId),
    eq(inventoryProducts.isActive, true),
    eq(inventoryProducts.trackInventory, true),
    sql`coalesce(${inventoryStockBalances.quantityOnHand}, 0) <= ${reorderExpr}`,
  ];
  if (query.search) filters.push(ilike(inventoryProducts.name, `%${query.search}%`));
  const where = and(...filters);
  const joinBalance = and(
    eq(inventoryStockBalances.organizationId, organizationId),
    eq(inventoryStockBalances.branchId, branchId),
    eq(inventoryStockBalances.productId, inventoryProducts.id),
  );
  const joinReorder = and(
    eq(inventoryBranchReorderLevels.organizationId, organizationId),
    eq(inventoryBranchReorderLevels.branchId, branchId),
    eq(inventoryBranchReorderLevels.productId, inventoryProducts.id),
  );

  const [items, totals] = await Promise.all([
    db.select({
      productId: inventoryProducts.id, sku: inventoryProducts.sku, name: inventoryProducts.name,
      unitAbbreviation: inventoryUnits.abbreviation,
      quantityOnHand: sql<string>`coalesce(${inventoryStockBalances.quantityOnHand}, 0)::text`,
      reorderLevel: sql<string>`${reorderExpr}::text`,
      shortage: sql<string>`greatest(${reorderExpr} - coalesce(${inventoryStockBalances.quantityOnHand}, 0), 0)::text`,
    }).from(inventoryProducts)
      .innerJoin(inventoryUnits, and(eq(inventoryUnits.organizationId, inventoryProducts.organizationId), eq(inventoryUnits.id, inventoryProducts.unitId)))
      .leftJoin(inventoryStockBalances, joinBalance)
      .leftJoin(inventoryBranchReorderLevels, joinReorder)
      .where(where).orderBy(sql`greatest(${reorderExpr} - coalesce(${inventoryStockBalances.quantityOnHand}, 0), 0) desc`, inventoryProducts.name)
      .limit(query.limit).offset((query.page - 1) * query.limit),
    db.select({ total: sql<number>`count(*)::int` }).from(inventoryProducts)
      .leftJoin(inventoryStockBalances, joinBalance)
      .leftJoin(inventoryBranchReorderLevels, joinReorder).where(where),
  ]);

  return { items, pagination: { page: query.page, limit: query.limit, total: totals[0]?.total ?? 0 } };
}

export async function setBranchReorderLevel(ctx: InventoryContext, branchId: string, productId: string, reorderLevel: number) {
  await assertBranch(ctx.organizationId, branchId);
  return db.transaction(async tx => {
    const [product] = await tx.select({ id: inventoryProducts.id, isActive: inventoryProducts.isActive, trackInventory: inventoryProducts.trackInventory })
      .from(inventoryProducts).where(and(eq(inventoryProducts.organizationId, ctx.organizationId), eq(inventoryProducts.id, productId))).limit(1);
    if (!product || !product.isActive || !product.trackInventory) throw new InventoryError("Select an active inventory-tracked product.", 404, "PRODUCT_NOT_FOUND");

    const [existing] = await tx.select().from(inventoryBranchReorderLevels).where(and(
      eq(inventoryBranchReorderLevels.organizationId, ctx.organizationId),
      eq(inventoryBranchReorderLevels.branchId, branchId),
      eq(inventoryBranchReorderLevels.productId, productId),
    )).for("update").limit(1);

    let result;
    if (existing) {
      [result] = await tx.update(inventoryBranchReorderLevels).set({ reorderLevel: reorderLevel.toFixed(3), updatedAt: new Date() })
        .where(eq(inventoryBranchReorderLevels.id, existing.id)).returning();
    } else {
      [result] = await tx.insert(inventoryBranchReorderLevels).values({
        organizationId: ctx.organizationId, branchId, productId, reorderLevel: reorderLevel.toFixed(3),
      }).returning();
    }

    const [module] = await tx.select({ id: modules.id }).from(modules).where(eq(modules.key, "inventory")).limit(1);
    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId, userId: ctx.userId, branchId, moduleId: module?.id ?? null,
      action: "inventory.reorder_level.updated", entityType: "inventory_branch_reorder_level", entityId: result.id,
      previousValues: existing ? { reorderLevel: existing.reorderLevel } : null,
      newValues: { productId, reorderLevel: result.reorderLevel }, metadata: { source: "inventory" },
      outcome: "success", ipAddress: ctx.ipAddress, userAgent: ctx.userAgent,
    });
    return result;
  });
}

export async function getInventoryValuation(organizationId: string, branchId: string, query: Query) {
  await assertBranch(organizationId, branchId);
  const filters = [
    eq(inventoryProducts.organizationId, organizationId),
    eq(inventoryProducts.isActive, true),
    eq(inventoryProducts.trackInventory, true),
  ];
  if (query.search) filters.push(ilike(inventoryProducts.name, `%${query.search}%`));

  const where = and(...filters);
  const joinBalance = and(
    eq(inventoryStockBalances.organizationId, organizationId),
    eq(inventoryStockBalances.branchId, branchId),
    eq(inventoryStockBalances.productId, inventoryProducts.id),
  );

  const [items, summary] = await Promise.all([
    db.select({
      productId: inventoryProducts.id, sku: inventoryProducts.sku, name: inventoryProducts.name,
      unitAbbreviation: inventoryUnits.abbreviation,
      quantityOnHand: sql<string>`coalesce(${inventoryStockBalances.quantityOnHand}, 0)::text`,
      unitCost: inventoryProducts.costPrice,
      inventoryValue: sql<string>`(coalesce(${inventoryStockBalances.quantityOnHand}, 0) * ${inventoryProducts.costPrice})::numeric(18,2)::text`,
      sellingPrice: inventoryProducts.sellingPrice,
    }).from(inventoryProducts)
      .innerJoin(inventoryUnits, and(eq(inventoryUnits.organizationId, inventoryProducts.organizationId), eq(inventoryUnits.id, inventoryProducts.unitId)))
      .leftJoin(inventoryStockBalances, joinBalance).where(where)
      .orderBy(inventoryProducts.name).limit(query.limit).offset((query.page - 1) * query.limit),
    db.select({
      productCount: sql<number>`count(*)::int`,
      totalQuantity: sql<string>`coalesce(sum(coalesce(${inventoryStockBalances.quantityOnHand}, 0)), 0)::numeric(18,3)::text`,
      totalCostValue: sql<string>`coalesce(sum(coalesce(${inventoryStockBalances.quantityOnHand}, 0) * ${inventoryProducts.costPrice}), 0)::numeric(18,2)::text`,
      totalRetailValue: sql<string>`coalesce(sum(coalesce(${inventoryStockBalances.quantityOnHand}, 0) * ${inventoryProducts.sellingPrice}), 0)::numeric(18,2)::text`,
    }).from(inventoryProducts).leftJoin(inventoryStockBalances, joinBalance).where(where),
  ]);

  return { items, summary: summary[0], valuationBasis: "current product cost price", pagination: { page: query.page, limit: query.limit } };
}

export async function getInventoryDashboard(organizationId: string, branchId: string) {
  await assertBranch(organizationId, branchId);
  const joinBalance = and(eq(inventoryStockBalances.organizationId, organizationId), eq(inventoryStockBalances.branchId, branchId), eq(inventoryStockBalances.productId, inventoryProducts.id));
  const joinReorder = and(eq(inventoryBranchReorderLevels.organizationId, organizationId), eq(inventoryBranchReorderLevels.branchId, branchId), eq(inventoryBranchReorderLevels.productId, inventoryProducts.id));

  const [summary] = await db.select({
    activeProducts: sql<number>`count(*)::int`,
    totalUnitsOnHand: sql<string>`coalesce(sum(coalesce(${inventoryStockBalances.quantityOnHand}, 0)), 0)::numeric(18,3)::text`,
    costValue: sql<string>`coalesce(sum(coalesce(${inventoryStockBalances.quantityOnHand}, 0) * ${inventoryProducts.costPrice}), 0)::numeric(18,2)::text`,
    retailValue: sql<string>`coalesce(sum(coalesce(${inventoryStockBalances.quantityOnHand}, 0) * ${inventoryProducts.sellingPrice}), 0)::numeric(18,2)::text`,
    lowStockProducts: sql<number>`count(*) filter (where coalesce(${inventoryStockBalances.quantityOnHand}, 0) <= ${reorderExpr})::int`,
    outOfStockProducts: sql<number>`count(*) filter (where coalesce(${inventoryStockBalances.quantityOnHand}, 0) = 0)::int`,
  }).from(inventoryProducts).leftJoin(inventoryStockBalances, joinBalance)
    .leftJoin(inventoryBranchReorderLevels, joinReorder)
    .where(and(eq(inventoryProducts.organizationId, organizationId), eq(inventoryProducts.isActive, true), eq(inventoryProducts.trackInventory, true)));

  const [movementSummary] = await db.select({
    movementsToday: sql<number>`count(*)::int`,
    unitsMovedToday: sql<string>`coalesce(sum(abs(${inventoryStockMovements.quantityChange})), 0)::numeric(18,3)::text`,
  }).from(inventoryStockMovements).where(and(
    eq(inventoryStockMovements.organizationId, organizationId), eq(inventoryStockMovements.branchId, branchId),
    gte(inventoryStockMovements.createdAt, sql`date_trunc('day', now())`),
  ));

  const recentMovements = await db.select({
    id: inventoryStockMovements.id, productId: inventoryStockMovements.productId,
    productName: inventoryProducts.name, sku: inventoryProducts.sku,
    movementType: inventoryStockMovements.movementType, quantityChange: inventoryStockMovements.quantityChange,
    reason: inventoryStockMovements.reason, createdAt: inventoryStockMovements.createdAt,
  }).from(inventoryStockMovements).innerJoin(inventoryProducts, and(
    eq(inventoryProducts.organizationId, inventoryStockMovements.organizationId), eq(inventoryProducts.id, inventoryStockMovements.productId),
  )).where(and(eq(inventoryStockMovements.organizationId, organizationId), eq(inventoryStockMovements.branchId, branchId)))
    .orderBy(desc(inventoryStockMovements.createdAt)).limit(8);

  return { summary, movementSummary, recentMovements };
}

export async function listMovementReport(organizationId: string, branchId: string, query: {
  productId?: string; movementType?: string; from?: string; to?: string; page: number; limit: number;
}) {
  await assertBranch(organizationId, branchId);
  const filters = [eq(inventoryStockMovements.organizationId, organizationId), eq(inventoryStockMovements.branchId, branchId)];
  if (query.productId) filters.push(eq(inventoryStockMovements.productId, query.productId));
  if (query.movementType) filters.push(eq(inventoryStockMovements.movementType, query.movementType));
  if (query.from) filters.push(gte(inventoryStockMovements.createdAt, new Date(query.from)));
  if (query.to) filters.push(lte(inventoryStockMovements.createdAt, new Date(query.to)));
  const where = and(...filters);

  const [items, count] = await Promise.all([
    db.select({
      id: inventoryStockMovements.id, productId: inventoryStockMovements.productId,
      productName: inventoryProducts.name, sku: inventoryProducts.sku,
      movementType: inventoryStockMovements.movementType, quantityChange: inventoryStockMovements.quantityChange,
      quantityBefore: inventoryStockMovements.quantityBefore, quantityAfter: inventoryStockMovements.quantityAfter,
      reason: inventoryStockMovements.reason, referenceType: inventoryStockMovements.referenceType,
      referenceId: inventoryStockMovements.referenceId, createdBy: inventoryStockMovements.createdBy,
      createdAt: inventoryStockMovements.createdAt,
    }).from(inventoryStockMovements).innerJoin(inventoryProducts, and(
      eq(inventoryProducts.organizationId, inventoryStockMovements.organizationId), eq(inventoryProducts.id, inventoryStockMovements.productId),
    )).where(where).orderBy(desc(inventoryStockMovements.createdAt)).limit(query.limit).offset((query.page - 1) * query.limit),
    db.select({ total: sql<number>`count(*)::int` }).from(inventoryStockMovements).where(where),
  ]);

  return { items, pagination: { page: query.page, limit: query.limit, total: count[0]?.total ?? 0 } };
}
