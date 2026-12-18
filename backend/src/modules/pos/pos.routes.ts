import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireOrganizationContext } from "../../middleware/organization.middleware";
import { requireModule } from "../../middleware/module.middleware";
import { requireInventoryBranchAccess, requireInventoryPermission } from "../../middleware/inventory.middleware";
import {
  cashMovementHandler, checkoutHandler, closeRegisterHandler, currentRegisterHandler,
  getSaleHandler, listSalesHandler, openRegisterHandler, returnSaleHandler,
  searchProductsHandler, voidSaleHandler, salesReportHandler, paymentReconciliationHandler,
  cashierReportHandler, listReturnsHandler, receiptHandler,
} from "./pos.controller";

export const posRouter = Router();
posRouter.use(authenticate, requireOrganizationContext, requireModule("pos"));
posRouter.use("/branches/:branchId", requireInventoryBranchAccess);

posRouter.get("/branches/:branchId/register/current", requireInventoryPermission("pos.sessions.read"), currentRegisterHandler);
posRouter.post("/branches/:branchId/register/open", requireInventoryPermission("pos.sessions.manage"), openRegisterHandler);
posRouter.post("/branches/:branchId/register/:sessionId/close", requireInventoryPermission("pos.sessions.manage"), closeRegisterHandler);
posRouter.post("/branches/:branchId/register/:sessionId/cash-movements", requireInventoryPermission("pos.cash.manage"), cashMovementHandler);

posRouter.get("/branches/:branchId/products", requireInventoryPermission("pos.sales.create"), searchProductsHandler);
posRouter.post("/branches/:branchId/checkout", requireInventoryPermission("pos.sales.create"), checkoutHandler);
posRouter.get("/branches/:branchId/sales", requireInventoryPermission("pos.sales.read"), listSalesHandler);
posRouter.get("/branches/:branchId/sales/:saleId", requireInventoryPermission("pos.sales.read"), getSaleHandler);
posRouter.post("/branches/:branchId/sales/:saleId/void", requireInventoryPermission("pos.sales.void"), voidSaleHandler);
posRouter.post("/branches/:branchId/sales/:saleId/returns", requireInventoryPermission("pos.returns.manage"), returnSaleHandler);

posRouter.get("/branches/:branchId/reports/sales", requireInventoryPermission("pos.reports.read"), salesReportHandler);
posRouter.get("/branches/:branchId/reports/cashiers", requireInventoryPermission("pos.reports.read"), cashierReportHandler);
posRouter.get("/branches/:branchId/reconciliation/payments", requireInventoryPermission("pos.reconciliation.read"), paymentReconciliationHandler);
posRouter.get("/branches/:branchId/returns", requireInventoryPermission("pos.returns.read"), listReturnsHandler);
posRouter.get("/branches/:branchId/sales/:saleId/receipt", requireInventoryPermission("pos.receipts.read"), receiptHandler);
