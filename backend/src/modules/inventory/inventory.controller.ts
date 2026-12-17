import type { Request, Response } from "express";
import {
  createCategorySchema, createProductSchema, createUnitSchema,
  movementListQuerySchema, productListQuerySchema, stockAdjustmentSchema,
  stockListQuerySchema, updateCategorySchema, updateProductSchema,
  updateUnitSchema, uuidSchema,
} from "./inventory.schemas";
import {
  adjustStock, createCategory, createProduct, createUnit, getProduct,
  InventoryError, listBranchStock, listCategories, listProducts,
  listStockMovements, listUnits, updateCategory, updateProduct, updateUnit,
} from "./inventory.service";

function context(req: Request) {
  if (!req.auth?.userId || !req.organization?.id) return null;
  return {
    organizationId: req.organization.id, userId: req.auth.userId,
    ipAddress: req.ip ?? null, userAgent: req.get("user-agent") ?? null,
  };
}
function sendError(res: Response, error: unknown) {
  if (error instanceof InventoryError) {
    res.status(error.statusCode).json({ success: false, error: { code: error.code, message: error.message } });
    return;
  }
  if (typeof error === "object" && error !== null && "code" in error && error.code === "23503") {
    res.status(409).json({ success: false, error: { code: "RECORD_IN_USE", message: "This record is in use and cannot be changed or removed." } });
    return;
  }
  console.error("Inventory operation failed:", error);
  res.status(500).json({ success: false, error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected inventory error occurred." } });
}
function getId(req: Request, res: Response, key: string): string | null {
  const parsed = uuidSchema.safeParse(req.params[key]);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "INVALID_ID", message: `A valid ${key} is required.` } });
    return null;
  }
  return parsed.data;
}
function validationError(res: Response, message: string, details: unknown) {
  res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message, details } });
}

export async function listCategoriesHandler(req: Request, res: Response) {
  const ctx = context(req); if (!ctx) { res.status(401).json({ success: false }); return; }
  try { res.status(200).json({ success: true, data: { categories: await listCategories(ctx.organizationId) } }); }
  catch (error) { sendError(res, error); }
}
export async function createCategoryHandler(req: Request, res: Response) {
  const ctx = context(req); if (!ctx) { res.status(401).json({ success: false }); return; }
  const parsed = createCategorySchema.safeParse(req.body);
  if (!parsed.success) { validationError(res, "Provide valid category details.", parsed.error.issues); return; }
  try { res.status(201).json({ success: true, data: { category: await createCategory(ctx, parsed.data) } }); }
  catch (error) { sendError(res, error); }
}
export async function updateCategoryHandler(req: Request, res: Response) {
  const ctx = context(req); const id = getId(req, res, "categoryId");
  if (!ctx || !id) return;
  const parsed = updateCategorySchema.safeParse(req.body);
  if (!parsed.success) { validationError(res, "Provide valid category updates.", parsed.error.issues); return; }
  try { res.status(200).json({ success: true, data: { category: await updateCategory(ctx, id, parsed.data) } }); }
  catch (error) { sendError(res, error); }
}
export async function listUnitsHandler(req: Request, res: Response) {
  const ctx = context(req); if (!ctx) { res.status(401).json({ success: false }); return; }
  try { res.status(200).json({ success: true, data: { units: await listUnits(ctx.organizationId) } }); }
  catch (error) { sendError(res, error); }
}
export async function createUnitHandler(req: Request, res: Response) {
  const ctx = context(req); if (!ctx) { res.status(401).json({ success: false }); return; }
  const parsed = createUnitSchema.safeParse(req.body);
  if (!parsed.success) { validationError(res, "Provide valid unit details.", parsed.error.issues); return; }
  try { res.status(201).json({ success: true, data: { unit: await createUnit(ctx, parsed.data) } }); }
  catch (error) { sendError(res, error); }
}
export async function updateUnitHandler(req: Request, res: Response) {
  const ctx = context(req); const id = getId(req, res, "unitId");
  if (!ctx || !id) return;
  const parsed = updateUnitSchema.safeParse(req.body);
  if (!parsed.success) { validationError(res, "Provide valid unit updates.", parsed.error.issues); return; }
  try { res.status(200).json({ success: true, data: { unit: await updateUnit(ctx, id, parsed.data) } }); }
  catch (error) { sendError(res, error); }
}
export async function listProductsHandler(req: Request, res: Response) {
  const ctx = context(req); if (!ctx) { res.status(401).json({ success: false }); return; }
  const parsed = productListQuerySchema.safeParse(req.query);
  if (!parsed.success) { validationError(res, "Provide valid product filters.", parsed.error.issues); return; }
  try {
    const result = await listProducts(ctx.organizationId, { ...parsed.data, includeInactive: parsed.data.includeInactive === "true" });
    res.status(200).json({ success: true, data: result });
  } catch (error) { sendError(res, error); }
}
export async function createProductHandler(req: Request, res: Response) {
  const ctx = context(req); if (!ctx) { res.status(401).json({ success: false }); return; }
  const parsed = createProductSchema.safeParse(req.body);
  if (!parsed.success) { validationError(res, "Provide valid product details.", parsed.error.issues); return; }
  try { res.status(201).json({ success: true, data: { product: await createProduct(ctx, parsed.data) } }); }
  catch (error) { sendError(res, error); }
}
export async function getProductHandler(req: Request, res: Response) {
  const ctx = context(req); const id = getId(req, res, "productId");
  if (!ctx || !id) return;
  try { res.status(200).json({ success: true, data: { product: await getProduct(ctx.organizationId, id) } }); }
  catch (error) { sendError(res, error); }
}
export async function updateProductHandler(req: Request, res: Response) {
  const ctx = context(req); const id = getId(req, res, "productId");
  if (!ctx || !id) return;
  const parsed = updateProductSchema.safeParse(req.body);
  if (!parsed.success) { validationError(res, "Provide valid product updates.", parsed.error.issues); return; }
  try { res.status(200).json({ success: true, data: { product: await updateProduct(ctx, id, parsed.data) } }); }
  catch (error) { sendError(res, error); }
}
export async function listBranchStockHandler(req: Request, res: Response) {
  const ctx = context(req); const branchId = getId(req, res, "branchId");
  if (!ctx || !branchId) return;
  const parsed = stockListQuerySchema.safeParse(req.query);
  if (!parsed.success) { validationError(res, "Provide valid stock filters.", parsed.error.issues); return; }
  try {
    const result = await listBranchStock(ctx.organizationId, branchId, { ...parsed.data, lowStockOnly: parsed.data.lowStockOnly === "true" });
    res.status(200).json({ success: true, data: result });
  } catch (error) { sendError(res, error); }
}
export async function adjustStockHandler(req: Request, res: Response) {
  const ctx = context(req); const branchId = getId(req, res, "branchId"); const productId = getId(req, res, "productId");
  if (!ctx || !branchId || !productId) return;
  const parsed = stockAdjustmentSchema.safeParse(req.body);
  if (!parsed.success) { validationError(res, "Provide a valid stock adjustment.", parsed.error.issues); return; }
  try {
    const result = await adjustStock(ctx, branchId, productId, parsed.data);
    res.status(201).json({ success: true, data: result });
  } catch (error) { sendError(res, error); }
}
export async function listStockMovementsHandler(req: Request, res: Response) {
  const ctx = context(req); const branchId = getId(req, res, "branchId");
  if (!ctx || !branchId) return;
  const parsed = movementListQuerySchema.safeParse(req.query);
  if (!parsed.success) { validationError(res, "Provide valid movement filters.", parsed.error.issues); return; }
  try {
    const result = await listStockMovements(ctx.organizationId, branchId, parsed.data);
    res.status(200).json({ success: true, data: result });
  } catch (error) { sendError(res, error); }
}
