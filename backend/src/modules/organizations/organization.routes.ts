import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware";
import { requireOrganizationContext } from "../../middleware/organization.middleware";
import {
  createOrganizationHandler,
  currentOrganizationHandler,
  listOrganizationsHandler,
  switchOrganizationHandler,
} from "./organization.controller";

export const organizationRouter = Router();

organizationRouter.use(authenticate);

organizationRouter.get("/", listOrganizationsHandler);
organizationRouter.post("/", createOrganizationHandler);
organizationRouter.post("/:organizationId/switch", switchOrganizationHandler);
organizationRouter.get("/current", requireOrganizationContext, currentOrganizationHandler);
