import { and, desc, eq, ilike, inArray, sql } from "drizzle-orm";
import { db } from "../../db/client";
import {
  auditLogs, branches, inventoryCategories, inventoryProducts,
  inventoryStockBalances, inventoryStockMovements, inventoryUnits, modules,
} from "../../db/schema";

export class InventoryError extends Error {
  constructor(message: string, public readonly statusCode: number, public readonly code: string) {
    super(message);
    this.name = "InventoryError";
  }
}
export interface InventoryContext {
  organizationId: string;
  userId: string;
  ipAddress: string | null;
  userAgent: string | null;
}
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function audit(
  tx: Tx, context: InventoryContext, action: string, entityType: string,
  entityId: string, newValues: unknown, previousValues?: unknown, branchId?: string
) {
  const [inventoryModule] = await tx.select({ id: modules.id }).from(modules)
    .where(eq(modules.key, "inventory")).limit(1);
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
    metadata: { source: "inventory" },
    outcome: "success",
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

export async function listCategories(organizationId: string) {
  return db.select().from(inventoryCategories)
    .where(eq(inventoryCategories.organizationId, organizationId))
    .orderBy(inventoryCategories.name);
}
export async function createCategory(context: InventoryContext, input: { name: string; description?: string }) {
  try {
    return await db.transaction(async (tx) => {
      const [created] = await tx.insert(inventoryCategories).values({
        organizationId: context.organizationId, name: input.name,
        description: input.description || null, createdBy: context.userId,
      }).returning();
      await audit(tx, context, "inventory.category.created", "inventory_category", created.id, created);
      return created;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new InventoryError("A category with this name already exists.", 409, "CATEGORY_NAME_EXISTS");
    throw error;
  }
}
export async function updateCategory(context: InventoryContext, categoryId: string, input: {
  name?: string; description?: string; isActive?: boolean;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(inventoryCategories)
        .where(and(eq(inventoryCategories.id, categoryId), eq(inventoryCategories.organizationId, context.organizationId))).limit(1);
      if (!existing) throw new InventoryError("Category not found.", 404, "CATEGORY_NOT_FOUND");
      const [updated] = await tx.update(inventoryCategories).set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      }).where(and(eq(inventoryCategories.id, categoryId), eq(inventoryCategories.organizationId, context.organizationId))).returning();
      await audit(tx, context, "inventory.category.updated", "inventory_category", categoryId, input, { name: existing.name, description: existing.description, isActive: existing.isActive });
      return updated;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new InventoryError("A category with this name already exists.", 409, "CATEGORY_NAME_EXISTS");
    throw error;
  }
}
export async function listUnits(organizationId: string) {
  return db.select().from(inventoryUnits).where(eq(inventoryUnits.organizationId, organizationId)).orderBy(inventoryUnits.name);
}
export async function createUnit(context: InventoryContext, input: { name: string; abbreviation: string }) {
  try {
    return await db.transaction(async (tx) => {
      const [created] = await tx.insert(inventoryUnits).values({
        organizationId: context.organizationId, name: input.name,
        abbreviation: input.abbreviation, createdBy: context.userId,
      }).returning();
      await audit(tx, context, "inventory.unit.created", "inventory_unit", created.id, created);
      return created;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new InventoryError("A unit with this abbreviation already exists.", 409, "UNIT_ABBREVIATION_EXISTS");
    throw error;
  }
}
export async function updateUnit(context: InventoryContext, unitId: string, input: {
  name?: string; abbreviation?: string; isActive?: boolean;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(inventoryUnits)
        .where(and(eq(inventoryUnits.id, unitId), eq(inventoryUnits.organizationId, context.organizationId))).limit(1);
      if (!existing) throw new InventoryError("Unit not found.", 404, "UNIT_NOT_FOUND");
      const [updated] = await tx.update(inventoryUnits).set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.abbreviation !== undefined ? { abbreviation: input.abbreviation } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      }).where(and(eq(inventoryUnits.id, unitId), eq(inventoryUnits.organizationId, context.organizationId))).returning();
      await audit(tx, context, "inventory.unit.updated", "inventory_unit", unitId, input, { name: existing.name, abbreviation: existing.abbreviation, isActive: existing.isActive });
      return updated;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new InventoryError("A unit with this abbreviation already exists.", 409, "UNIT_ABBREVIATION_EXISTS");
    throw error;
  }
}

export async function listProducts(organizationId: string, query: {
  search?: string; categoryId?: string; includeInactive: boolean; page: number; limit: number;
}) {
  const filters = [eq(inventoryProducts.organizationId, organizationId)];
  if (!query.includeInactive) filters.push(eq(inventoryProducts.isActive, true));
  if (query.categoryId) filters.push(eq(inventoryProducts.categoryId, query.categoryId));
  if (query.search) filters.push(ilike(inventoryProducts.name, `%${query.search}%`));
  const where = and(...filters);
  const [items, count] = await Promise.all([
    db.select({
      id: inventoryProducts.id, sku: inventoryProducts.sku, barcode: inventoryProducts.barcode,
      name: inventoryProducts.name, description: inventoryProducts.description,
      categoryId: inventoryProducts.categoryId, categoryName: inventoryCategories.name,
      unitId: inventoryProducts.unitId, unitName: inventoryUnits.name, unitAbbreviation: inventoryUnits.abbreviation,
      costPrice: inventoryProducts.costPrice, sellingPrice: inventoryProducts.sellingPrice,
      reorderLevel: inventoryProducts.reorderLevel, trackInventory: inventoryProducts.trackInventory,
      isActive: inventoryProducts.isActive, createdAt: inventoryProducts.createdAt,
    }).from(inventoryProducts)
      .innerJoin(inventoryUnits, and(eq(inventoryProducts.organizationId, inventoryUnits.organizationId), eq(inventoryProducts.unitId, inventoryUnits.id)))
      .leftJoin(inventoryCategories, and(eq(inventoryProducts.organizationId, inventoryCategories.organizationId), eq(inventoryProducts.categoryId, inventoryCategories.id)))
      .where(where).orderBy(inventoryProducts.name)
      .limit(query.limit).offset((query.page - 1) * query.limit),
    db.select({ total: sql<number>`count(*)::int` })
      .from(inventoryProducts)
      .where(where),
  ]);
  return { items, pagination: { page: query.page, limit: query.limit, total: count[0]?.total ?? 0 } };
}

export async function createProduct(context: InventoryContext, input: {
  sku: string; barcode?: string; name: string; description?: string;
  categoryId?: string | null; unitId: string; costPrice: number; sellingPrice: number;
  reorderLevel: number; trackInventory: boolean;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [unit] = await tx.select({ id: inventoryUnits.id, isActive: inventoryUnits.isActive })
        .from(inventoryUnits).where(and(eq(inventoryUnits.id, input.unitId), eq(inventoryUnits.organizationId, context.organizationId))).limit(1);
      if (!unit || !unit.isActive) throw new InventoryError("Select an active unit belonging to this organization.", 400, "INVALID_UNIT");
      if (input.categoryId) {
        const [category] = await tx.select({ id: inventoryCategories.id, isActive: inventoryCategories.isActive })
          .from(inventoryCategories).where(and(eq(inventoryCategories.id, input.categoryId), eq(inventoryCategories.organizationId, context.organizationId))).limit(1);
        if (!category || !category.isActive) throw new InventoryError("Select an active category belonging to this organization.", 400, "INVALID_CATEGORY");
      }
      const [created] = await tx.insert(inventoryProducts).values({
        organizationId: context.organizationId, categoryId: input.categoryId ?? null,
        unitId: input.unitId, sku: input.sku.toUpperCase(), barcode: input.barcode || null,
        name: input.name, description: input.description || null,
        costPrice: input.costPrice.toFixed(2), sellingPrice: input.sellingPrice.toFixed(2),
        reorderLevel: input.reorderLevel.toFixed(3), trackInventory: input.trackInventory,
        createdBy: context.userId,
      }).returning();
      await audit(tx, context, "inventory.product.created", "inventory_product", created.id, created);
      return created;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new InventoryError("The SKU or barcode is already used by another product in this organization.", 409, "PRODUCT_IDENTIFIER_EXISTS");
    throw error;
  }
}
export async function getProduct(organizationId: string, productId: string) {
  const [product] = await db.select().from(inventoryProducts)
    .where(and(eq(inventoryProducts.id, productId), eq(inventoryProducts.organizationId, organizationId))).limit(1);
  if (!product) throw new InventoryError("Product not found.", 404, "PRODUCT_NOT_FOUND");
  return product;
}
export async function updateProduct(context: InventoryContext, productId: string, input: {
  sku?: string; barcode?: string | null; name?: string; description?: string;
  categoryId?: string | null; unitId?: string; costPrice?: number; sellingPrice?: number;
  reorderLevel?: number; trackInventory?: boolean; isActive?: boolean;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(inventoryProducts)
        .where(and(eq(inventoryProducts.id, productId), eq(inventoryProducts.organizationId, context.organizationId))).limit(1);
      if (!existing) throw new InventoryError("Product not found.", 404, "PRODUCT_NOT_FOUND");
      if (input.unitId) {
        const [unit] = await tx.select({ id: inventoryUnits.id, isActive: inventoryUnits.isActive })
          .from(inventoryUnits).where(and(eq(inventoryUnits.id, input.unitId), eq(inventoryUnits.organizationId, context.organizationId))).limit(1);
        if (!unit || !unit.isActive) throw new InventoryError("Select an active unit belonging to this organization.", 400, "INVALID_UNIT");
      }
      if (input.categoryId) {
        const [category] = await tx.select({ id: inventoryCategories.id, isActive: inventoryCategories.isActive })
          .from(inventoryCategories).where(and(eq(inventoryCategories.id, input.categoryId), eq(inventoryCategories.organizationId, context.organizationId))).limit(1);
        if (!category || !category.isActive) throw new InventoryError("Select an active category belonging to this organization.", 400, "INVALID_CATEGORY");
      }
      const values = {
        ...(input.sku !== undefined ? { sku: input.sku.toUpperCase() } : {}),
        ...(input.barcode !== undefined ? { barcode: input.barcode || null } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.unitId !== undefined ? { unitId: input.unitId } : {}),
        ...(input.costPrice !== undefined ? { costPrice: input.costPrice.toFixed(2) } : {}),
        ...(input.sellingPrice !== undefined ? { sellingPrice: input.sellingPrice.toFixed(2) } : {}),
        ...(input.reorderLevel !== undefined ? { reorderLevel: input.reorderLevel.toFixed(3) } : {}),
        ...(input.trackInventory !== undefined ? { trackInventory: input.trackInventory } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      };
      const [updated] = await tx.update(inventoryProducts).set(values)
        .where(and(eq(inventoryProducts.id, productId), eq(inventoryProducts.organizationId, context.organizationId))).returning();
      await audit(tx, context, "inventory.product.updated", "inventory_product", productId, values, {
        sku: existing.sku, barcode: existing.barcode, name: existing.name, isActive: existing.isActive,
      });
      return updated;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new InventoryError("The SKU or barcode is already used by another product in this organization.", 409, "PRODUCT_IDENTIFIER_EXISTS");
    throw error;
  }
}

export async function listBranchStock(organizationId: string, branchId: string, query: {
  search?: string; lowStockOnly: boolean; page: number; limit: number;
}) {
  const filters = [
    eq(inventoryProducts.organizationId, organizationId),
    eq(inventoryProducts.isActive, true),
    eq(inventoryProducts.trackInventory, true),
  ];
  if (query.search) filters.push(ilike(inventoryProducts.name, `%${query.search}%`));
  if (query.lowStockOnly) filters.push(sql`coalesce(${inventoryStockBalances.quantityOnHand}, 0) <= ${inventoryProducts.reorderLevel}`);
  const where = and(...filters);
  const balanceJoin = and(
    eq(inventoryStockBalances.organizationId, organizationId),
    eq(inventoryStockBalances.branchId, branchId),
    eq(inventoryStockBalances.productId, inventoryProducts.id),
  );
  const [items, count] = await Promise.all([
    db.select({
      productId: inventoryProducts.id, sku: inventoryProducts.sku, name: inventoryProducts.name,
      unitAbbreviation: inventoryUnits.abbreviation,
      quantityOnHand: sql<string>`coalesce(${inventoryStockBalances.quantityOnHand}, 0)::text`,
      reorderLevel: inventoryProducts.reorderLevel, costPrice: inventoryProducts.costPrice,
      sellingPrice: inventoryProducts.sellingPrice,
      isLowStock: sql<boolean>`coalesce(${inventoryStockBalances.quantityOnHand}, 0) <= ${inventoryProducts.reorderLevel}`,
    }).from(inventoryProducts)
      .innerJoin(inventoryUnits, and(eq(inventoryUnits.organizationId, inventoryProducts.organizationId), eq(inventoryUnits.id, inventoryProducts.unitId)))
      .leftJoin(inventoryStockBalances, balanceJoin)
      .where(where).orderBy(inventoryProducts.name).limit(query.limit).offset((query.page - 1) * query.limit),
    db.select({ total: sql<number>`count(*)::int` }).from(inventoryProducts)
      .leftJoin(inventoryStockBalances, balanceJoin).where(where),
  ]);
  return { items, pagination: { page: query.page, limit: query.limit, total: count[0]?.total ?? 0 } };
}

export async function adjustStock(context: InventoryContext, branchId: string, productId: string, input: {
  direction: "in" | "out"; quantity: number; reason: string; referenceType?: string; referenceId?: string;
}) {
  return db.transaction(async (tx) => {
    const [branch] = await tx.select({ id: branches.id }).from(branches)
      .where(and(eq(branches.id, branchId), eq(branches.organizationId, context.organizationId), eq(branches.status, "active"))).limit(1);
    if (!branch) throw new InventoryError("Active branch not found.", 404, "BRANCH_NOT_FOUND");
    const [product] = await tx.select({
      id: inventoryProducts.id, trackInventory: inventoryProducts.trackInventory, name: inventoryProducts.name,
    }).from(inventoryProducts).where(and(
      eq(inventoryProducts.id, productId), eq(inventoryProducts.organizationId, context.organizationId),
      eq(inventoryProducts.isActive, true),
    )).limit(1);
    if (!product) throw new InventoryError("Active product not found.", 404, "PRODUCT_NOT_FOUND");
    if (!product.trackInventory) throw new InventoryError("Stock cannot be adjusted for a product that does not track inventory.", 400, "INVENTORY_NOT_TRACKED");

    await tx.insert(inventoryStockBalances).values({
      organizationId: context.organizationId, branchId, productId, quantityOnHand: "0",
    }).onConflictDoNothing({
      target: [inventoryStockBalances.organizationId, inventoryStockBalances.branchId, inventoryStockBalances.productId],
    });
    const [balance] = await tx.select().from(inventoryStockBalances).where(and(
      eq(inventoryStockBalances.organizationId, context.organizationId),
      eq(inventoryStockBalances.branchId, branchId),
      eq(inventoryStockBalances.productId, productId),
    )).for("update").limit(1);
    if (!balance) throw new InventoryError("Stock balance could not be initialized.", 500, "STOCK_BALANCE_ERROR");

    const before = Number(balance.quantityOnHand);
    const delta = input.direction === "in" ? input.quantity : -input.quantity;
    const after = Number((before + delta).toFixed(3));
    if (after < 0) throw new InventoryError("This adjustment would make stock negative.", 409, "INSUFFICIENT_STOCK");
    const [updatedBalance] = await tx.update(inventoryStockBalances).set({
      quantityOnHand: after.toFixed(3), updatedAt: new Date(),
    }).where(eq(inventoryStockBalances.id, balance.id)).returning();
    const [movement] = await tx.insert(inventoryStockMovements).values({
      organizationId: context.organizationId, branchId, productId,
      movementType: input.direction === "in" ? "adjustment_in" : "adjustment_out",
      quantityChange: delta.toFixed(3), quantityBefore: before.toFixed(3), quantityAfter: after.toFixed(3),
      reason: input.reason, referenceType: input.referenceType || null,
      referenceId: input.referenceId || null, createdBy: context.userId,
    }).returning();
    await audit(tx, context, "inventory.stock.adjusted", "inventory_stock_balance", updatedBalance.id, {
      productId, movementId: movement.id, direction: input.direction,
      quantity: input.quantity, quantityBefore: before, quantityAfter: after, reason: input.reason,
    }, { quantityOnHand: before }, branchId);
    return { balance: updatedBalance, movement };
  });
}

export async function listStockMovements(organizationId: string, branchId: string, query: {
  productId?: string; page: number; limit: number;
}) {
  const filters = [
    eq(inventoryStockMovements.organizationId, organizationId),
    eq(inventoryStockMovements.branchId, branchId),
  ];
  if (query.productId) filters.push(eq(inventoryStockMovements.productId, query.productId));
  const where = and(...filters);
  const [items, count] = await Promise.all([
    db.select({
      id: inventoryStockMovements.id, productId: inventoryStockMovements.productId,
      productName: inventoryProducts.name, sku: inventoryProducts.sku,
      movementType: inventoryStockMovements.movementType,
      quantityChange: inventoryStockMovements.quantityChange,
      quantityBefore: inventoryStockMovements.quantityBefore,
      quantityAfter: inventoryStockMovements.quantityAfter,
      reason: inventoryStockMovements.reason, referenceType: inventoryStockMovements.referenceType,
      referenceId: inventoryStockMovements.referenceId, createdBy: inventoryStockMovements.createdBy,
      createdAt: inventoryStockMovements.createdAt,
    }).from(inventoryStockMovements)
      .innerJoin(inventoryProducts, and(
        eq(inventoryProducts.organizationId, inventoryStockMovements.organizationId),
        eq(inventoryProducts.id, inventoryStockMovements.productId),
      )).where(where).orderBy(desc(inventoryStockMovements.createdAt))
      .limit(query.limit).offset((query.page - 1) * query.limit),
    db.select({ total: sql<number>`count(*)::int` }).from(inventoryStockMovements).where(where),
  ]);
  return { items, pagination: { page: query.page, limit: query.limit, total: count[0]?.total ?? 0 } };
}
