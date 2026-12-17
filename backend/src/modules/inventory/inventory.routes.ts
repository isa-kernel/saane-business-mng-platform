import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireOrganizationContext } from "../../middleware/organization.middleware";
import { requireModule } from "../../middleware/module.middleware";
import { requireInventoryBranchAccess, requireInventoryPermission } from "../../middleware/inventory.middleware";
import {
  adjustStockHandler, createCategoryHandler, createProductHandler, createUnitHandler,
  getProductHandler, listBranchStockHandler, listCategoriesHandler, listProductsHandler,
  listStockMovementsHandler, listUnitsHandler, updateCategoryHandler, updateProductHandler,
  updateUnitHandler,
} from "./inventory.controller";
import { stocktakeRouter } from "./stocktake.routes";
import { transferRouter } from "./transfer.routes";
import { inventoryInsightsRouter } from "./inventory-insights.routes";

export const inventoryRouter = Router();
inventoryRouter.use(authenticate, requireOrganizationContext, requireModule("inventory"));

inventoryRouter.get("/categories", requireInventoryPermission("inventory.products.read"), listCategoriesHandler);
inventoryRouter.post("/categories", requireInventoryPermission("inventory.categories.manage"), createCategoryHandler);
inventoryRouter.patch("/categories/:categoryId", requireInventoryPermission("inventory.categories.manage"), updateCategoryHandler);

inventoryRouter.get("/units", requireInventoryPermission("inventory.products.read"), listUnitsHandler);
inventoryRouter.post("/units", requireInventoryPermission("inventory.units.manage"), createUnitHandler);
inventoryRouter.patch("/units/:unitId", requireInventoryPermission("inventory.units.manage"), updateUnitHandler);

inventoryRouter.get("/products", requireInventoryPermission("inventory.products.read"), listProductsHandler);
inventoryRouter.post("/products", requireInventoryPermission("inventory.products.manage"), createProductHandler);
inventoryRouter.get("/products/:productId", requireInventoryPermission("inventory.products.read"), getProductHandler);
inventoryRouter.patch("/products/:productId", requireInventoryPermission("inventory.products.manage"), updateProductHandler);

inventoryRouter.get("/branches/:branchId/stock",
  requireInventoryBranchAccess, requireInventoryPermission("inventory.stock.read"), listBranchStockHandler);
inventoryRouter.get("/branches/:branchId/stock/movements",
  requireInventoryBranchAccess, requireInventoryPermission("inventory.stock.read"), listStockMovementsHandler);
inventoryRouter.post("/branches/:branchId/stock/products/:productId/adjustments",
  requireInventoryBranchAccess, requireInventoryPermission("inventory.stock.adjust"), adjustStockHandler);

inventoryRouter.use("/branches/:branchId/stocktakes", stocktakeRouter);
inventoryRouter.use("/branches/:branchId/transfers", transferRouter);

inventoryRouter.use("/", inventoryInsightsRouter);
