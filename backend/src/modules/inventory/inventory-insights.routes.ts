import { Router } from "express";
import { requireInventoryBranchAccess, requireInventoryPermission } from "../../middleware/inventory.middleware";
import {
  branchReorderLevelHandler, inventoryDashboardHandler, lowStockHandler, movementReportHandler, valuationHandler,
} from "./inventory-insights.controller";

export const inventoryInsightsRouter = Router();
inventoryInsightsRouter.get("/dashboard", requireInventoryPermission("inventory.reports.read"), inventoryDashboardHandler);
inventoryInsightsRouter.get("/branches/:branchId/stock/low-stock", requireInventoryBranchAccess, requireInventoryPermission("inventory.stock.read"), lowStockHandler);
inventoryInsightsRouter.put("/branches/:branchId/stock/products/:productId/reorder-level", requireInventoryBranchAccess, requireInventoryPermission("inventory.products.manage"), branchReorderLevelHandler);
inventoryInsightsRouter.get("/branches/:branchId/stock/valuation", requireInventoryBranchAccess, requireInventoryPermission("inventory.reports.read"), valuationHandler);
inventoryInsightsRouter.get("/branches/:branchId/stock/movement-report", requireInventoryBranchAccess, requireInventoryPermission("inventory.reports.read"), movementReportHandler);
