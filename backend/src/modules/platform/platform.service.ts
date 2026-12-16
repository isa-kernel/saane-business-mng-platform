import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "../../db/client";
import {
  auditLogs, modules, organizations, organizationModules,
  organizationSubscriptions, planModules, platformAdministrators,
  subscriptionPlans,
} from "../../db/schema";

export class PlatformError extends Error {
  constructor(message: string, public readonly statusCode: number, public readonly code: string) {
    super(message);
    this.name = "PlatformError";
  }
}

export interface PlatformContext {
  userId: string;
  ipAddress: string | null;
  userAgent: string | null;
}

async function writePlatformAudit(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  context: PlatformContext,
  action: string,
  entityType: string,
  entityId: string,
  organizationId: string | null,
  newValues: unknown,
  previousValues?: unknown
) {
  await tx.insert(auditLogs).values({
    organizationId,
    userId: context.userId,
    action,
    entityType,
    entityId,
    newValues: newValues as object,
    previousValues: previousValues as object | undefined,
    metadata: { source: "platform_administration" },
    outcome: "success",
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

export async function listPlatformOrganizations() {
  const rows = await db.select({
    id: organizations.id,
    name: organizations.name,
    slug: organizations.slug,
    email: organizations.email,
    countryCode: organizations.countryCode,
    defaultCurrency: organizations.defaultCurrency,
    status: organizations.status,
    createdAt: organizations.createdAt,
  }).from(organizations).orderBy(desc(organizations.createdAt));
  return rows;
}

export async function updatePlatformOrganizationStatus(
  context: PlatformContext,
  organizationId: string,
  status: "active" | "suspended" | "archived",
  reason?: string
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(organizations)
      .where(eq(organizations.id, organizationId)).limit(1);
    if (!existing) throw new PlatformError("Organization not found.", 404, "ORGANIZATION_NOT_FOUND");
    const [updated] = await tx.update(organizations)
      .set({ status, updatedAt: new Date() })
      .where(eq(organizations.id, organizationId)).returning();
    await writePlatformAudit(tx, context, `organization.${status}`, "organization", organizationId, organizationId,
      { status, reason: reason ?? null }, { status: existing.status });
    return updated;
  });
}

export async function listPlans() {
  const plans = await db.select().from(subscriptionPlans).orderBy(subscriptionPlans.name);
  const mappings = plans.length ? await db.select({
    planId: planModules.planId,
    moduleKey: modules.key,
    moduleName: modules.name,
  }).from(planModules).innerJoin(modules, eq(planModules.moduleId, modules.id))
    .where(inArray(planModules.planId, plans.map((plan) => plan.id))) : [];
  return plans.map((plan) => ({
    ...plan,
    modules: mappings.filter((mapping) => mapping.planId === plan.id)
      .map(({ moduleKey, moduleName }) => ({ key: moduleKey, name: moduleName })),
  }));
}

export async function createPlan(context: PlatformContext, input: {
  name: string; key: string; description?: string; price: number; currency: string;
  billingInterval: "monthly" | "yearly"; isActive: boolean; moduleKeys: string[];
}) {
  return db.transaction(async (tx) => {
    const selectedModules = input.moduleKeys.length
      ? await tx.select().from(modules).where(and(inArray(modules.key, input.moduleKeys), eq(modules.isAvailable, true)))
      : [];
    if (selectedModules.length !== input.moduleKeys.length) {
      throw new PlatformError("One or more selected modules do not exist or are unavailable.", 400, "INVALID_PLAN_MODULES");
    }
    const [plan] = await tx.insert(subscriptionPlans).values({
      name: input.name, key: input.key, description: input.description || null,
      price: input.price.toFixed(2), currency: input.currency.toUpperCase(),
      billingInterval: input.billingInterval, isActive: input.isActive,
    }).returning();
    if (selectedModules.length) {
      await tx.insert(planModules).values(selectedModules.map((module) => ({ planId: plan.id, moduleId: module.id })));
    }
    await writePlatformAudit(tx, context, "subscription_plan.created", "subscription_plan", plan.id, null,
      { name: plan.name, key: plan.key, price: plan.price, currency: plan.currency, billingInterval: plan.billingInterval, moduleKeys: input.moduleKeys });
    return plan;
  });
}

export async function updatePlan(context: PlatformContext, planId: string, input: {
  name?: string; description?: string | null; price?: number; currency?: string;
  billingInterval?: "monthly" | "yearly"; isActive?: boolean; moduleKeys?: string[];
}) {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(subscriptionPlans).where(eq(subscriptionPlans.id, planId)).limit(1);
    if (!existing) throw new PlatformError("Subscription plan not found.", 404, "PLAN_NOT_FOUND");
    let selectedModules: { id: string; key: string }[] | undefined;
    if (input.moduleKeys) {
      selectedModules = input.moduleKeys.length
        ? await tx.select({ id: modules.id, key: modules.key }).from(modules)
          .where(and(inArray(modules.key, input.moduleKeys), eq(modules.isAvailable, true)))
        : [];
      if (selectedModules.length !== input.moduleKeys.length) {
        throw new PlatformError("One or more selected modules do not exist or are unavailable.", 400, "INVALID_PLAN_MODULES");
      }
      await tx.delete(planModules).where(eq(planModules.planId, planId));
      if (selectedModules.length) await tx.insert(planModules).values(selectedModules.map((module) => ({ planId, moduleId: module.id })));
    }
    const values = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.price !== undefined ? { price: input.price.toFixed(2) } : {}),
      ...(input.currency !== undefined ? { currency: input.currency.toUpperCase() } : {}),
      ...(input.billingInterval !== undefined ? { billingInterval: input.billingInterval } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    };
    const [updated] = await tx.update(subscriptionPlans).set(values)
      .where(eq(subscriptionPlans.id, planId)).returning();
    await writePlatformAudit(tx, context, "subscription_plan.updated", "subscription_plan", planId, null,
      { ...values, moduleKeys: input.moduleKeys }, { name: existing.name, price: existing.price, isActive: existing.isActive });
    return updated;
  });
}

export async function getOrganizationSubscription(organizationId: string) {
  const [subscription] = await db.select({
    id: organizationSubscriptions.id,
    organizationId: organizationSubscriptions.organizationId,
    planId: organizationSubscriptions.planId,
    planName: subscriptionPlans.name,
    status: organizationSubscriptions.status,
    startAt: organizationSubscriptions.startAt,
    currentPeriodStart: organizationSubscriptions.currentPeriodStart,
    currentPeriodEnd: organizationSubscriptions.currentPeriodEnd,
    trialEndsAt: organizationSubscriptions.trialEndsAt,
    canceledAt: organizationSubscriptions.canceledAt,
    createdAt: organizationSubscriptions.createdAt,
  }).from(organizationSubscriptions)
    .innerJoin(subscriptionPlans, eq(organizationSubscriptions.planId, subscriptionPlans.id))
    .where(eq(organizationSubscriptions.organizationId, organizationId))
    .orderBy(desc(organizationSubscriptions.createdAt)).limit(1);
  return subscription ?? null;
}

export async function assignOrganizationSubscription(context: PlatformContext, organizationId: string, input: {
  planId: string; status: "trialing" | "active" | "past_due" | "canceled" | "expired";
  startAt?: Date; currentPeriodStart?: Date | null; currentPeriodEnd?: Date | null; trialEndsAt?: Date | null;
}) {
  return db.transaction(async (tx) => {
    const [organization] = await tx.select({ id: organizations.id }).from(organizations)
      .where(eq(organizations.id, organizationId)).limit(1);
    if (!organization) throw new PlatformError("Organization not found.", 404, "ORGANIZATION_NOT_FOUND");
    const [plan] = await tx.select({ id: subscriptionPlans.id, isActive: subscriptionPlans.isActive })
      .from(subscriptionPlans).where(eq(subscriptionPlans.id, input.planId)).limit(1);
    if (!plan || !plan.isActive) throw new PlatformError("An active subscription plan is required.", 400, "PLAN_NOT_ACTIVE");

    const [current] = await tx.select().from(organizationSubscriptions)
      .where(and(
        eq(organizationSubscriptions.organizationId, organizationId),
        inArray(organizationSubscriptions.status, ["trialing", "active", "past_due"])
      )).limit(1);
    if (current) {
      throw new PlatformError("This organization already has a current subscription. Update its status or end it before assigning another.", 409, "CURRENT_SUBSCRIPTION_EXISTS");
    }
    const [created] = await tx.insert(organizationSubscriptions).values({
      organizationId, planId: input.planId, status: input.status,
      ...(input.startAt ? { startAt: input.startAt } : {}),
      ...(input.currentPeriodStart !== undefined ? { currentPeriodStart: input.currentPeriodStart } : {}),
      ...(input.currentPeriodEnd !== undefined ? { currentPeriodEnd: input.currentPeriodEnd } : {}),
      ...(input.trialEndsAt !== undefined ? { trialEndsAt: input.trialEndsAt } : {}),
      ...(input.status === "canceled" ? { canceledAt: new Date() } : {}),
    }).returning();
    await writePlatformAudit(tx, context, "subscription.assigned", "organization_subscription", created.id, organizationId,
      { planId: input.planId, status: input.status });
    return created;
  });
}

export async function changeOrganizationSubscriptionStatus(
  context: PlatformContext, organizationId: string,
  status: "trialing" | "active" | "past_due" | "canceled" | "expired"
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(organizationSubscriptions)
      .where(and(eq(organizationSubscriptions.organizationId, organizationId),
        inArray(organizationSubscriptions.status, ["trialing", "active", "past_due"])))
      .limit(1);
    if (!existing) throw new PlatformError("Current subscription not found.", 404, "SUBSCRIPTION_NOT_FOUND");
    const [updated] = await tx.update(organizationSubscriptions).set({
      status,
      updatedAt: new Date(),
      ...(status === "canceled" ? { canceledAt: new Date() } : {}),
    }).where(eq(organizationSubscriptions.id, existing.id)).returning();
    await writePlatformAudit(tx, context, "subscription.status_changed", "organization_subscription", existing.id, organizationId,
      { status }, { status: existing.status });
    return updated;
  });
}

export async function listPlatformModules() {
  return db.select().from(modules).orderBy(modules.name);
}
