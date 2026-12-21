import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import type { ErrorRequestHandler } from "express";

import { env } from "./config/env";
import { healthRouter } from "./routes/health.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { organizationRouter } from "./modules/organizations/organization.routes";
import { organizationAdminRouter } from "./modules/organization-admin/organization-admin.routes";
import { invitationRouter } from "./modules/invitations/invitation.routes";
import { platformRouter } from "./modules/platform/platform.routes";
import { inventoryRouter } from "./modules/inventory/inventory.routes";
import { posRouter } from "./modules/pos/pos.routes";
import { financeRouter } from "./modules/finance/finance.routes";
import { crmRouter } from "./modules/crm/crm.routes";
import { procurementRouter } from "./modules/procurement/procurement.routes";
import { hrRouter } from "./modules/hr/hr.routes";

const app = express();

if (env.NODE_ENV === "production") app.set("trust proxy", 1);

app.use(helmet());
app.use(cors({
  origin: env.FRONTEND_URL,
  credentials: true,
  allowedHeaders: ["Content-Type", "Authorization", "X-Organization-Id"],
}));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/organizations", organizationRouter);
app.use("/api/organization-admin", organizationAdminRouter);
app.use("/api/invitations", invitationRouter);
app.use("/api/platform", platformRouter);
app.use("/api/inventory", inventoryRouter);
app.use("/api/pos", posRouter);
app.use("/api/finance", financeRouter);
app.use("/api/crm", crmRouter);
app.use("/api/procurement", procurementRouter);
app.use("/api/hr", hrRouter);

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  console.error("Unhandled API error:", error);
  res.status(500).json({ success: false, error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected server error occurred." } });
};
app.use(errorHandler);

export default app;
