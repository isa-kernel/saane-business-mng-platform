
import { pgEnum } from "drizzle-orm/pg-core";

export const userStatusEnum = pgEnum("user_status", [
  "active",
  "invited",
  "suspended",
]);

export const organizationStatusEnum = pgEnum("organization_status", [
  "active",
  "suspended",
  "archived",
]);

export const membershipStatusEnum = pgEnum("membership_status", [
  "invited",
  "active",
  "suspended",
  "removed",
]);

export const membershipAccessScopeEnum = pgEnum(
  "membership_access_scope",
  ["organization", "assigned_branches"]
);

export const branchStatusEnum = pgEnum("branch_status", [
  "active",
  "inactive",
]);

export const organizationModuleStatusEnum = pgEnum(
  "organization_module_status",
  ["enabled", "disabled"]
);

export const subscriptionStatusEnum = pgEnum(
  "subscription_status",
  ["trialing", "active", "past_due", "canceled", "expired"]
);

export const billingIntervalEnum = pgEnum("billing_interval", [
  "monthly",
  "yearly",
]);

export const auditOutcomeEnum = pgEnum("audit_outcome", [
  "success",
  "failure",
]);
