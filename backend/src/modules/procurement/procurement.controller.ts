
import type { Request, Response } from "express";
import { z } from "zod";
import * as s from "./procurement.schemas";
import * as service from "./procurement.service";

function context(req: Request): service.ProcurementContext | null {
  if (!req.auth?.userId || !req.organization?.id) return null;
  return {
    organizationId: req.organization.id,
    userId: req.auth.userId,
    ipAddress: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
  };
}

function id(req: Request, res: Response, key: string) {
  const v = req.params[key];
  if (typeof v !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)) {
    res.status(400).json({ success: false, error: { code: "INVALID_ID", message: `A valid ${key} is required.` } });
    return null;
  }
  return v;
}

function action(req: Request, res: Response, allowed: string[], label: string): string | null {
  // Procurement action routes are registered as explicit endpoints, for example:
  // POST /branches/:branchId/requisitions/:requisitionId/submit
  // They do not define an :action route parameter. Read the final path segment
  // when Express has therefore not populated req.params.action.
  const routeParam = req.params.action;
  const pathSegments = req.path.split("/").filter(Boolean);
  const pathAction = pathSegments[pathSegments.length - 1];
  const value = routeParam ?? pathAction;
  const valueString = Array.isArray(value) ? value[0] : value;

  if (typeof valueString !== "string" || !allowed.includes(valueString)) {
    res.status(400).json({ success: false, error: { code: "INVALID_ACTION", message: `Unsupported ${label} action.` } });
    return null;
  }

  return valueString;
}

function fail(res: Response, e: any) {
  if (e instanceof service.ProcurementError) {
    res.status(e.statusCode).json({ success: false, error: { code: e.code, message: e.message } });
    return;
  }
  if (e?.code === "23505") {
    res.status(409).json({ success: false, error: { code: "PROCUREMENT_CONFLICT", message: "The record conflicts with an existing record." } });
    return;
  }
  console.error("Procurement operation failed:", e);
  res.status(500).json({ success: false, error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected procurement error occurred." } });
}

function run(res: Response, fn: () => Promise<unknown>, status = 200) {
  void fn().then(data => res.status(status).json({ success: true, data })).catch(e => fail(res, e));
}

function parse(res: Response, schema: any, value: any) {
  const p = schema.safeParse(value);
  if (!p.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid procurement details.", details: p.error.issues } });
    return null;
  }
  return p.data;
}

export function requisitions(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId");
  if (!c || !branch) return;
  const p = parse(res, s.listSchema, req.query);
  if (p) run(res, () => service.listRequisitions(c.organizationId, branch, p));
}

export function createRequisition(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId");
  if (!c || !branch) return;
  const p = parse(res, s.requisitionSchema, req.body);
  if (p) run(res, () => service.createRequisition(c, branch, p), 201);
}

export function updateRequisition(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId"), request = id(req, res, "requisitionId");
  if (!c || !branch || !request) return;
  const p = parse(res, s.requisitionSchema, req.body);
  if (p) run(res, () => service.updateRequisition(c, branch, request, p));
}

export function requisitionDetails(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId"), request = id(req, res, "requisitionId");
  if (!c || !branch || !request) return;
  run(res, () => service.requisitionDetails(c.organizationId, branch, request));
}

export function requisitionAction(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId"), request = id(req, res, "requisitionId");
  if (!c || !branch || !request) return;
  const a = action(req, res, ["submit", "approve", "reject", "cancel"], "requisition");
  if (!a) return;
  run(res, () => service.transitionRequisition(c, branch, request, a as any));
}

export function convertRequisition(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId"), request = id(req, res, "requisitionId");
  if (!c || !branch || !request) return;
  const p = parse(res, s.requisitionConvertSchema, req.body);
  if (p) run(res, () => service.convertRequisition(c, branch, request, p), 201);
}

export function suppliers(req: Request, res: Response) {
  const c = context(req);
  if (!c) return;
  run(res, () => service.listSuppliers(c.organizationId, typeof req.query.q === "string" ? req.query.q : undefined));
}

export function createSupplier(req: Request, res: Response) {
  const c = context(req);
  if (!c) return;
  const p = parse(res, s.supplierSchema, req.body);
  if (p) run(res, () => service.createSupplier(c, p), 201);
}

export function updateSupplier(req: Request, res: Response) {
  const c = context(req), supplierId = id(req, res, "supplierId");
  if (!c || !supplierId) return;
  const p = parse(res, s.supplierUpdateSchema, req.body);
  if (p) run(res, () => service.updateSupplier(c, supplierId, p));
}

export function orders(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId");
  if (!c || !branch) return;
  const p = parse(res, s.listSchema, req.query);
  if (p) run(res, () => service.listOrders(c.organizationId, branch, p));
}

export function createOrder(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId");
  if (!c || !branch) return;
  const p = parse(res, s.purchaseOrderSchema, req.body);
  if (p) run(res, () => service.createOrder(c, branch, p), 201);
}

export function updateOrder(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId"), order = id(req, res, "orderId");
  if (!c || !branch || !order) return;
  const p = parse(res, s.purchaseOrderSchema, req.body);
  if (p) run(res, () => service.updateOrder(c, branch, order, p));
}

export function getOrder(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId"), order = id(req, res, "orderId");
  if (!c || !branch || !order) return;
  run(res, () => service.getOrder(c.organizationId, branch, order));
}

export function orderAction(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId"), order = id(req, res, "orderId");
  if (!c || !branch || !order) return;
  const a = action(req, res, ["submit", "approve", "reject", "issue", "cancel"], "purchase order");
  if (!a) return;
  run(res, () => service.transitionOrder(c, branch, order, a as any, req.body?.reason));
}

export function receiveOrder(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId"), order = id(req, res, "orderId");
  if (!c || !branch || !order) return;
  const p = parse(res, s.receiveSchema, req.body);
  if (p) run(res, () => service.receiveOrder(c, branch, order, p), 201);
}

export function receipts(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId");
  if (!c || !branch) return;
  const p = parse(res, s.listSchema, req.query);
  if (p) run(res, () => service.listReceipts(c.organizationId, branch, p));
}

export function createReturn(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId");
  if (!c || !branch) return;
  const p = parse(res, s.returnSchema, req.body);
  if (p) run(res, () => service.createSupplierReturn(c, branch, p), 201);
}

export function returnAction(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId"), returnId = id(req, res, "returnId");
  if (!c || !branch || !returnId) return;
  const a = action(req, res, ["submit", "approve", "reject", "complete", "cancel"], "supplier return");
  if (!a) return;
  run(res, () => service.transitionSupplierReturn(c, branch, returnId, a as any, req.body?.reason));
}

export function dashboard(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId");
  if (!c || !branch) return;
  run(res, () => service.dashboard(c.organizationId, branch));
}


export function matchFinanceBill(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId"), order = id(req, res, "orderId");
  if (!c || !branch || !order) return;
  const p = parse(res, z.object({ financeBillId: z.string().uuid(), supplierInvoiceReference: z.string().trim().min(1).max(160) }), req.body);
  if (p) run(res, () => service.matchFinanceBill(c, branch, order, p), 201);
}

export function financeBillMatches(req: Request, res: Response) {
  const c = context(req), branch = id(req, res, "branchId"), order = id(req, res, "orderId");
  if (!c || !branch || !order) return;
  run(res, () => service.listFinanceBillMatches(c.organizationId, branch, order));
}
