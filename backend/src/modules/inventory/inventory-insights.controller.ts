import type { Request, Response } from "express";
import { z } from "zod";
import { InventoryError } from "./inventory.service";
import {
  branchReorderLevelSchema, inventoryInsightsQuerySchema, movementReportQuerySchema,
} from "./inventory-insights.schemas";
import {
  getInventoryDashboard, getInventoryValuation, listLowStock, listMovementReport, setBranchReorderLevel,
} from "./inventory-insights.service";

function context(req: Request) {
  if (!req.auth?.userId || !req.organization?.id) return null;
  return { organizationId: req.organization.id, userId: req.auth.userId, ipAddress: req.ip ?? null, userAgent: req.get("user-agent") ?? null };
}
function error(res: Response, value: unknown) {
  if (value instanceof InventoryError) { res.status(value.statusCode).json({ success: false, error: { code: value.code, message: value.message } }); return; }
  console.error("Inventory insights operation failed:", value);
  res.status(500).json({ success: false, error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected inventory error occurred." } });
}
function uuid(value: unknown) { return z.string().uuid().safeParse(value); }

export async function inventoryDashboardHandler(req: Request, res: Response) {
  const ctx = context(req); const branch = uuid(req.query.branchId);
  if (!ctx) { res.status(401).json({ success: false }); return; }
  if (!branch.success) { res.status(400).json({ success: false, error: { code: "INVALID_BRANCH_ID", message: "A valid branchId query parameter is required." } }); return; }
  try { res.status(200).json({ success: true, data: await getInventoryDashboard(ctx.organizationId, branch.data) }); } catch (e) { error(res, e); }
}
export async function lowStockHandler(req: Request, res: Response) {
  const ctx = context(req); const branch = uuid(req.params.branchId); const parsed = inventoryInsightsQuerySchema.safeParse(req.query);
  if (!ctx) { res.status(401).json({ success: false }); return; }
  if (!branch.success || !parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid stock filters." } }); return; }
  try { res.status(200).json({ success: true, data: await listLowStock(ctx.organizationId, branch.data, parsed.data) }); } catch (e) { error(res, e); }
}
export async function branchReorderLevelHandler(req: Request, res: Response) {
  const ctx = context(req); const branch = uuid(req.params.branchId); const product = uuid(req.params.productId); const parsed = branchReorderLevelSchema.safeParse(req.body);
  if (!ctx) { res.status(401).json({ success: false }); return; }
  if (!branch.success || !product.success || !parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid branch, product and reorder level." } }); return; }
  try { res.status(200).json({ success: true, data: { reorderLevel: await setBranchReorderLevel(ctx, branch.data, product.data, parsed.data.reorderLevel) } }); } catch (e) { error(res, e); }
}
export async function valuationHandler(req: Request, res: Response) {
  const ctx = context(req); const branch = uuid(req.params.branchId); const parsed = inventoryInsightsQuerySchema.safeParse(req.query);
  if (!ctx) { res.status(401).json({ success: false }); return; }
  if (!branch.success || !parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid valuation filters." } }); return; }
  try { res.status(200).json({ success: true, data: await getInventoryValuation(ctx.organizationId, branch.data, parsed.data) }); } catch (e) { error(res, e); }
}
export async function movementReportHandler(req: Request, res: Response) {
  const ctx = context(req); const branch = uuid(req.params.branchId); const parsed = movementReportQuerySchema.safeParse(req.query);
  if (!ctx) { res.status(401).json({ success: false }); return; }
  if (!branch.success || !parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid movement report filters.", details: parsed.success ? undefined : parsed.error.issues } }); return; }
  try { res.status(200).json({ success: true, data: await listMovementReport(ctx.organizationId, branch.data, parsed.data) }); } catch (e) { error(res, e); }
}
