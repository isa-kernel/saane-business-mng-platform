import type { Request, Response } from "express";
import {
  cashMovementSchema, checkoutSchema, closeRegisterSchema, openRegisterSchema,
  productSearchSchema, returnSaleSchema, saleListSchema, voidSaleSchema, reportFilterSchema, returnListSchema, decideReturnSchema, receiptSettingsSchema, registerSessionListSchema,
} from "./pos.schemas";
import {
  closeRegister, checkout, createCashMovement, getCurrentRegister, getSale,
  listSales, openRegister, PosError, returnSale, searchProducts, voidSale,
  getSalesReport, getPaymentReconciliation, getCashierReport, listReturns, decideReturn, getReceiptSettings, saveReceiptSettings,
  listRegisterSessions, getRegisterSessionDetail,
} from "./pos.service";

function context(req: Request) {
  if (!req.auth?.userId || !req.organization?.id) return null;
  return { organizationId: req.organization.id, userId: req.auth.userId, defaultCurrency: req.organization.defaultCurrency, ipAddress: req.ip ?? null, userAgent: req.get("user-agent") ?? null };
}
function id(req: Request, res: Response, key: string) {
  const value = req.params[key];
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    res.status(400).json({ success: false, error: { code: "INVALID_ID", message: `A valid ${key} is required.` } }); return null;
  }
  return value;
}
function fail(res: Response, error: unknown) {
  if (error instanceof PosError) { res.status(error.statusCode).json({ success: false, error: { code: error.code, message: error.message } }); return; }
  if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
    res.status(409).json({ success: false, error: { code: "POS_CONFLICT", message: "This operation conflicts with an existing POS record." } }); return;
  }
  console.error("POS operation failed:", error);
  res.status(500).json({ success: false, error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected POS error occurred." } });
}
function validation(res: Response, message: string, details: unknown) {
  res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message, details } });
}
export async function currentRegisterHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  try { res.json({ success: true, data: { session: await getCurrentRegister(c, branchId) } }); } catch (e) { fail(res, e); }
}
export async function registerSessionsHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  const p = registerSessionListSchema.safeParse(req.query);
  if (!p.success) return validation(res, "Provide valid register session filters.", p.error.issues);
  try { res.json({ success: true, data: await listRegisterSessions(c.organizationId, branchId, p.data) }); } catch (e) { fail(res, e); }
}
export async function registerSessionDetailHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"), sessionId = id(req, res, "sessionId");
  if (!c || !branchId || !sessionId) return;
  try { res.json({ success: true, data: { detail: await getRegisterSessionDetail(c.organizationId, branchId, sessionId) } }); } catch (e) { fail(res, e); }
}
export async function openRegisterHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  const p = openRegisterSchema.safeParse(req.body); if (!p.success) return validation(res, "Provide valid opening details.", p.error.issues);
  try { res.status(201).json({ success: true, data: { session: await openRegister(c, branchId, p.data) } }); } catch (e) { fail(res, e); }
}
export async function closeRegisterHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"), sessionId = id(req, res, "sessionId"); if (!c || !branchId || !sessionId) return;
  const p = closeRegisterSchema.safeParse(req.body); if (!p.success) return validation(res, "Provide valid closing details.", p.error.issues);
  try { res.json({ success: true, data: { session: await closeRegister(c, branchId, sessionId, p.data) } }); } catch (e) { fail(res, e); }
}
export async function cashMovementHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"), sessionId = id(req, res, "sessionId"); if (!c || !branchId || !sessionId) return;
  const p = cashMovementSchema.safeParse(req.body); if (!p.success) return validation(res, "Provide valid cash movement details.", p.error.issues);
  try { res.status(201).json({ success: true, data: await createCashMovement(c, branchId, sessionId, p.data) }); } catch (e) { fail(res, e); }
}
export async function searchProductsHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  const p = productSearchSchema.safeParse(req.query); if (!p.success) return validation(res, "Provide valid product search filters.", p.error.issues);
  try { res.json({ success: true, data: { products: await searchProducts(c.organizationId, branchId, p.data.q, p.data.limit) } }); } catch (e) { fail(res, e); }
}
export async function checkoutHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  const p = checkoutSchema.safeParse(req.body); if (!p.success) return validation(res, "Provide valid checkout details.", p.error.issues);
  try { res.status(201).json({ success: true, data: await checkout(c, branchId, p.data) }); } catch (e) { fail(res, e); }
}
export async function listSalesHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  const p = saleListSchema.safeParse(req.query); if (!p.success) return validation(res, "Provide valid sale filters.", p.error.issues);
  try { res.json({ success: true, data: await listSales(c.organizationId, branchId, p.data) }); } catch (e) { fail(res, e); }
}
export async function getSaleHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"), saleId = id(req, res, "saleId"); if (!c || !branchId || !saleId) return;
  try { res.json({ success: true, data: { sale: await getSale(c.organizationId, branchId, saleId) } }); } catch (e) { fail(res, e); }
}
export async function voidSaleHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"), saleId = id(req, res, "saleId"); if (!c || !branchId || !saleId) return;
  const p = voidSaleSchema.safeParse(req.body); if (!p.success) return validation(res, "Provide a valid void reason.", p.error.issues);
  try { res.json({ success: true, data: { sale: await voidSale(c, branchId, saleId, p.data.reason) } }); } catch (e) { fail(res, e); }
}
export async function returnSaleHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"), saleId = id(req, res, "saleId"); if (!c || !branchId || !saleId) return;
  const p = returnSaleSchema.safeParse(req.body); if (!p.success) return validation(res, "Provide valid return details.", p.error.issues);
  try { res.status(201).json({ success: true, data: await returnSale(c, branchId, saleId, p.data) }); } catch (e) { fail(res, e); }
}

export async function salesReportHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  const p = reportFilterSchema.safeParse(req.query); if (!p.success) return validation(res, "Provide valid report dates.", p.error.issues);
  try { res.json({ success: true, data: await getSalesReport(c.organizationId, branchId, p.data) }); } catch (e) { fail(res, e); }
}
export async function paymentReconciliationHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  const p = reportFilterSchema.safeParse(req.query); if (!p.success) return validation(res, "Provide valid reconciliation dates.", p.error.issues);
  try { res.json({ success: true, data: await getPaymentReconciliation(c.organizationId, branchId, p.data) }); } catch (e) { fail(res, e); }
}
export async function cashierReportHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  const p = reportFilterSchema.safeParse(req.query); if (!p.success) return validation(res, "Provide valid report dates.", p.error.issues);
  try { res.json({ success: true, data: { cashiers: await getCashierReport(c.organizationId, branchId, p.data) } }); } catch (e) { fail(res, e); }
}
export async function listReturnsHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  const p = returnListSchema.safeParse(req.query); if (!p.success) return validation(res, "Provide valid return filters.", p.error.issues);
  try { res.json({ success: true, data: await listReturns(c.organizationId, branchId, p.data) }); } catch (e) { fail(res, e); }
}
export async function receiptHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"), saleId = id(req, res, "saleId"); if (!c || !branchId || !saleId) return;
  try { res.json({ success: true, data: { receipt: await getSale(c.organizationId, branchId, saleId) } }); } catch (e) { fail(res, e); }
}

export async function decideReturnHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"), returnId = id(req, res, "returnId"); if (!c || !branchId || !returnId) return;
  const p = decideReturnSchema.safeParse(req.body); if (!p.success) return validation(res, "Provide a valid return decision.", p.error.issues);
  try { res.json({ success: true, data: await decideReturn(c, branchId, returnId, p.data) }); } catch (e) { fail(res, e); }
}
export async function receiptSettingsHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  try { res.json({ success: true, data: { settings: await getReceiptSettings(c.organizationId, branchId) } }); } catch (e) { fail(res, e); }
}
export async function updateReceiptSettingsHandler(req: Request, res: Response) {
  const c = context(req), branchId = id(req, res, "branchId"); if (!c || !branchId) return;
  const p = receiptSettingsSchema.safeParse(req.body); if (!p.success) return validation(res, "Provide valid receipt settings.", p.error.issues);
  try { res.json({ success: true, data: { settings: await saveReceiptSettings(c, branchId, p.data) } }); } catch (e) { fail(res, e); }
}
