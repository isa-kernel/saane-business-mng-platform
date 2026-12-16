import { and, eq } from "drizzle-orm";
import type { RequestHandler } from "express";
import { db } from "../db/client";
import { modules, organizationModules, organizationSubscriptions, planModules } from "../db/schema";

export function requireModule(moduleKey: string): RequestHandler {
  return async (req, res, next) => {
    const organizationId = req.organization?.id;
    if (!organizationId) {
      res.status(400).json({ success: false, error: { code: "ORGANIZATION_CONTEXT_REQUIRED", message: "Organization context is required." } });
      return;
    }
    try {
      const [module] = await db.select({
        id: modules.id,
        key: modules.key,
        name: modules.name,
      }).from(modules).where(and(eq(modules.key, moduleKey), eq(modules.isAvailable, true))).limit(1);
      if (!module) {
        res.status(404).json({ success: false, error: { code: "MODULE_UNAVAILABLE", message: "This module is not currently available." } });
        return;
      }
      const [activation] = await db.select({ status: organizationModules.status })
        .from(organizationModules)
        .where(and(
          eq(organizationModules.organizationId, organizationId),
          eq(organizationModules.moduleId, module.id),
          eq(organizationModules.status, "enabled")
        )).limit(1);
      if (!activation) {
        res.status(403).json({ success: false, error: { code: "MODULE_NOT_ENABLED", message: "This module is not enabled for your organization." } });
        return;
      }

      // No subscription means the organization is in the pre-billing setup period.
      // Once a current subscription exists, its plan becomes the source of module entitlement.
      const [subscription] = await db.select({
        id: organizationSubscriptions.id,
        planId: organizationSubscriptions.planId,
        status: organizationSubscriptions.status,
      }).from(organizationSubscriptions)
        .where(and(
          eq(organizationSubscriptions.organizationId, organizationId),
          // The partial unique index guarantees at most one current subscription.
          // Canceled and expired subscriptions are intentionally not selected here.
          // They are checked separately below to avoid silently treating them as no subscription.
          eq(organizationSubscriptions.status, "active")
        )).limit(1);

      const [trial] = subscription ? [undefined] : await db.select({
        id: organizationSubscriptions.id,
        planId: organizationSubscriptions.planId,
        status: organizationSubscriptions.status,
      }).from(organizationSubscriptions)
        .where(and(eq(organizationSubscriptions.organizationId, organizationId), eq(organizationSubscriptions.status, "trialing")))
        .limit(1);

      const [pastDue] = subscription || trial ? [undefined] : await db.select({
        id: organizationSubscriptions.id,
        planId: organizationSubscriptions.planId,
        status: organizationSubscriptions.status,
      }).from(organizationSubscriptions)
        .where(and(eq(organizationSubscriptions.organizationId, organizationId), eq(organizationSubscriptions.status, "past_due")))
        .limit(1);

      const current = subscription ?? trial ?? pastDue;
      if (current) {
        if (current.status === "past_due") {
          res.status(402).json({ success: false, error: { code: "SUBSCRIPTION_PAST_DUE", message: "Your organization's subscription requires attention." } });
          return;
        }
        const [entitlement] = await db.select({ moduleId: planModules.moduleId })
          .from(planModules)
          .where(and(eq(planModules.planId, current.planId), eq(planModules.moduleId, module.id)))
          .limit(1);
        if (!entitlement) {
          res.status(403).json({ success: false, error: { code: "MODULE_NOT_INCLUDED_IN_PLAN", message: "This module is not included in your organization's subscription plan." } });
          return;
        }
      } else {
        const [endedSubscription] = await db.select({ id: organizationSubscriptions.id })
          .from(organizationSubscriptions)
          .where(and(
            eq(organizationSubscriptions.organizationId, organizationId),
            // The schema enum supports these terminal states.
            // Either state means access must not fall back to the no-subscription setup policy.
            // The status checks are performed as separate queries for typed enum compatibility.
            eq(organizationSubscriptions.status, "canceled")
          )).limit(1);
        const [expiredSubscription] = endedSubscription ? [undefined] : await db.select({ id: organizationSubscriptions.id })
          .from(organizationSubscriptions)
          .where(and(eq(organizationSubscriptions.organizationId, organizationId), eq(organizationSubscriptions.status, "expired")))
          .limit(1);
        if (endedSubscription || expiredSubscription) {
          res.status(402).json({ success: false, error: { code: "SUBSCRIPTION_INACTIVE", message: "Your organization's subscription is not active." } });
          return;
        }
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
