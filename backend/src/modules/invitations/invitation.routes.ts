import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../../middleware/auth.middleware";
import { requireOrganizationContext } from "../../middleware/organization.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { acceptExistingInvitation, acceptNewInvitation, createInvitation } from "./invitation.controller";

export const invitationRouter = Router();
const acceptanceLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
invitationRouter.post("/accept", acceptanceLimiter, acceptNewInvitation);
invitationRouter.post("/accept-existing", acceptanceLimiter, authenticate, acceptExistingInvitation);
invitationRouter.post("/", authenticate, requireOrganizationContext, requirePermission("members.manage"), createInvitation);
