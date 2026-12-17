import { Router } from "express";
import { requireInventoryBranchAccess, requireInventoryPermission } from "../../middleware/inventory.middleware";
import {
  createStocktakeHandler, getStocktakeHandler, listStocktakesHandler,
  postStocktakeHandler, updateStocktakeLineHandler,
} from "./stocktake.controller";

export const stocktakeRouter = Router({ mergeParams: true });

stocktakeRouter.get(
  "/",
  requireInventoryBranchAccess,
  requireInventoryPermission("inventory.stock.read"),
  listStocktakesHandler,
);
stocktakeRouter.post(
  "/",
  requireInventoryBranchAccess,
  requireInventoryPermission("inventory.stock.adjust"),
  createStocktakeHandler,
);
stocktakeRouter.get(
  "/:stocktakeId",
  requireInventoryBranchAccess,
  requireInventoryPermission("inventory.stock.read"),
  getStocktakeHandler,
);
stocktakeRouter.patch(
  "/:stocktakeId/lines/:lineId",
  requireInventoryBranchAccess,
  requireInventoryPermission("inventory.stock.adjust"),
  updateStocktakeLineHandler,
);
stocktakeRouter.post(
  "/:stocktakeId/post",
  requireInventoryBranchAccess,
  requireInventoryPermission("inventory.stock.adjust"),
  postStocktakeHandler,
);
