import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePlatformAdmin } from "../../middleware/platform-admin.middleware";
import {
  assignSubscriptionHandler, changeSubscriptionStatusHandler,
  createPlanHandler, modulesHandler, organizationSubscriptionHandler,
  organizationsHandler, plansHandler, updateOrganizationStatusHandler,
  updatePlanHandler,
} from "./platform.controller";

export const platformRouter = Router();
platformRouter.use(authenticate, requirePlatformAdmin);

platformRouter.get("/organizations", organizationsHandler);
platformRouter.patch("/organizations/:organizationId/status", updateOrganizationStatusHandler);
platformRouter.get("/modules", modulesHandler);
platformRouter.get("/plans", plansHandler);
platformRouter.post("/plans", createPlanHandler);
platformRouter.patch("/plans/:planId", updatePlanHandler);
platformRouter.get("/organizations/:organizationId/subscription", organizationSubscriptionHandler);
platformRouter.put("/organizations/:organizationId/subscription", assignSubscriptionHandler);
platformRouter.patch("/organizations/:organizationId/subscription/status", changeSubscriptionStatusHandler);
