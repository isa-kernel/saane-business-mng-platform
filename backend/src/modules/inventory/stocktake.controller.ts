import type { Request, Response } from "express";
import {
  createStocktakeSchema, stocktakeListQuerySchema, updateStocktakeLineSchema,
} from "./stocktake.schemas";
import {
  createStocktake, getStocktake, listStocktakes, postStocktake,
  StocktakeError, updateStocktakeLine,
} from "./stocktake.service";

const uuidSchema = (value: unknown) => typeof value === "string"
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

function context(req: Request) {
  if (!req.auth?.userId || !req.organization?.id) return null;
  return {
    organizationId: req.organization.id,
    userId: req.auth.userId,
    ipAddress: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
  };
}
function sendError(res: Response, error: unknown) {
  if (error instanceof StocktakeError) {
    res.status(error.statusCode).json({ success: false, error: { code: error.code, message: error.message } });
    return;
  }
  console.error("Inventory stocktake operation failed:", error);
  res.status(500).json({ success: false, error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected stocktake error occurred." } });
}
function id(req: Request, res: Response, key: string): string | null {
  const value = req.params[key];
  if (!uuidSchema(value)) {
    res.status(400).json({ success: false, error: { code: "INVALID_ID", message: `A valid ${key} is required.` } });
    return null;
  }
  return value as string;
}
function validation(res: Response, message: string, details: unknown) {
  res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message, details } });
}

export async function listStocktakesHandler(req: Request, res: Response) {
  const ctx = context(req); const branchId = id(req, res, "branchId");
  if (!ctx || !branchId) return;
  const parsed = stocktakeListQuerySchema.safeParse(req.query);
  if (!parsed.success) { validation(res, "Provide valid stocktake filters.", parsed.error.issues); return; }
  try {
    res.status(200).json({ success: true, data: await listStocktakes(ctx.organizationId, branchId, parsed.data) });
  } catch (error) { sendError(res, error); }
}

export async function createStocktakeHandler(req: Request, res: Response) {
  const ctx = context(req); const branchId = id(req, res, "branchId");
  if (!ctx || !branchId) return;
  const parsed = createStocktakeSchema.safeParse(req.body);
  if (!parsed.success) { validation(res, "Provide valid stocktake details.", parsed.error.issues); return; }
  try {
    const stocktake = await createStocktake(ctx, branchId, parsed.data);
    res.status(201).json({ success: true, data: { stocktake } });
  } catch (error) { sendError(res, error); }
}

export async function getStocktakeHandler(req: Request, res: Response) {
  const ctx = context(req); const branchId = id(req, res, "branchId");
  const stocktakeId = id(req, res, "stocktakeId");
  if (!ctx || !branchId || !stocktakeId) return;
  try {
    const stocktake = await getStocktake(ctx.organizationId, branchId, stocktakeId);
    res.status(200).json({ success: true, data: { stocktake } });
  } catch (error) { sendError(res, error); }
}

export async function updateStocktakeLineHandler(req: Request, res: Response) {
  const ctx = context(req); const branchId = id(req, res, "branchId");
  const stocktakeId = id(req, res, "stocktakeId"); const lineId = id(req, res, "lineId");
  if (!ctx || !branchId || !stocktakeId || !lineId) return;
  const parsed = updateStocktakeLineSchema.safeParse(req.body);
  if (!parsed.success) { validation(res, "Provide a valid counted quantity.", parsed.error.issues); return; }
  try {
    const line = await updateStocktakeLine(ctx, branchId, stocktakeId, lineId, parsed.data.countedQuantity);
    res.status(200).json({ success: true, data: { line } });
  } catch (error) { sendError(res, error); }
}

export async function postStocktakeHandler(req: Request, res: Response) {
  const ctx = context(req); const branchId = id(req, res, "branchId");
  const stocktakeId = id(req, res, "stocktakeId");
  if (!ctx || !branchId || !stocktakeId) return;
  try {
    const result = await postStocktake(ctx, branchId, stocktakeId);
    res.status(200).json({ success: true, data: result });
  } catch (error) { sendError(res, error); }
}
