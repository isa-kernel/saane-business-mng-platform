import type { Request, Response } from "express";
import {
  assignSubscriptionSchema, createPlanSchema, organizationStatusSchema,
  subscriptionStatusSchema, updatePlanSchema, uuidSchema,
} from "./platform.schemas";
import {
  assignOrganizationSubscription, changeOrganizationSubscriptionStatus,
  createPlan, getOrganizationSubscription, listPlatformModules,
  listPlatformOrganizations, listPlans, PlatformError,
  updatePlatformOrganizationStatus, updatePlan,
} from "./platform.service";

function context(req: Request) {
  if (!req.auth?.userId) return null;
  return { userId: req.auth.userId, ipAddress: req.ip ?? null, userAgent: req.get("user-agent") ?? null };
}
function sendError(res: Response, error: unknown) {
  if (error instanceof PlatformError) {
    res.status(error.statusCode).json({ success: false, error: { code: error.code, message: error.message } });
    return;
  }
  console.error("Platform administration failed:", error);
  res.status(500).json({ success: false, error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected platform administration error occurred." } });
}
function paramId(req: Request, res: Response, name: string): string | null {
  const parsed = uuidSchema.safeParse(req.params[name]);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "INVALID_ID", message: `A valid ${name} is required.` } });
    return null;
  }
  return parsed.data;
}

export async function organizationsHandler(_req: Request, res: Response) {
  try { res.status(200).json({ success: true, data: { organizations: await listPlatformOrganizations() } }); }
  catch (error) { sendError(res, error); }
}
export async function updateOrganizationStatusHandler(req: Request, res: Response) {
  const ctx = context(req); const id = paramId(req, res, "organizationId");
  if (!ctx || !id) return;
  const parsed = organizationStatusSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide a valid organization status.", details: parsed.error.issues } }); return; }
  try {
    const organization = await updatePlatformOrganizationStatus(ctx, id, parsed.data.status, parsed.data.reason);
    res.status(200).json({ success: true, data: { organization } });
  } catch (error) { sendError(res, error); }
}
export async function plansHandler(_req: Request, res: Response) {
  try { res.status(200).json({ success: true, data: { plans: await listPlans() } }); }
  catch (error) { sendError(res, error); }
}
export async function createPlanHandler(req: Request, res: Response) {
  const ctx = context(req); if (!ctx) return;
  const parsed = createPlanSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid plan details.", details: parsed.error.issues } }); return; }
  try {
    const plan = await createPlan(ctx, parsed.data);
    res.status(201).json({ success: true, data: { plan } });
  } catch (error) { sendError(res, error); }
}
export async function updatePlanHandler(req: Request, res: Response) {
  const ctx = context(req); const id = paramId(req, res, "planId");
  if (!ctx || !id) return;
  const parsed = updatePlanSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid plan updates.", details: parsed.error.issues } }); return; }
  try {
    const plan = await updatePlan(ctx, id, parsed.data);
    res.status(200).json({ success: true, data: { plan } });
  } catch (error) { sendError(res, error); }
}
export async function modulesHandler(_req: Request, res: Response) {
  try { res.status(200).json({ success: true, data: { modules: await listPlatformModules() } }); }
  catch (error) { sendError(res, error); }
}
export async function organizationSubscriptionHandler(req: Request, res: Response) {
  const id = paramId(req, res, "organizationId"); if (!id) return;
  try { res.status(200).json({ success: true, data: { subscription: await getOrganizationSubscription(id) } }); }
  catch (error) { sendError(res, error); }
}
export async function assignSubscriptionHandler(req: Request, res: Response) {
  const ctx = context(req); const id = paramId(req, res, "organizationId");
  if (!ctx || !id) return;
  const parsed = assignSubscriptionSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide valid subscription details.", details: parsed.error.issues } }); return; }
  try {
    const subscription = await assignOrganizationSubscription(ctx, id, parsed.data);
    res.status(201).json({ success: true, data: { subscription } });
  } catch (error) { sendError(res, error); }
}
export async function changeSubscriptionStatusHandler(req: Request, res: Response) {
  const ctx = context(req); const id = paramId(req, res, "organizationId");
  if (!ctx || !id) return;
  const parsed = subscriptionStatusSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Provide a valid subscription status.", details: parsed.error.issues } }); return; }
  try {
    const subscription = await changeOrganizationSubscriptionStatus(ctx, id, parsed.data.status);
    res.status(200).json({ success: true, data: { subscription } });
  } catch (error) { sendError(res, error); }
}
