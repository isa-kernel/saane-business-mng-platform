# SAANE — Phase 4, Batch 4.1: Inventory Core

## Included
- Organization-owned product categories, units of measure, and products.
- Branch-specific stock balances.
- Transactional stock adjustments with row locking and negative-stock prevention.
- Immutable-by-API stock movement history.
- Organization and branch tenant isolation.
- Branch assignment checks and branch-aware role permissions.
- Inventory audit events.
- No new npm dependencies.

## Install
Merge the included `src` directory into:
`saane-business-platform/backend/src`

New files:
- `src/db/schema/inventory.ts`
- `src/middleware/inventory.middleware.ts`
- `src/modules/inventory/inventory.schemas.ts`
- `src/modules/inventory/inventory.service.ts`
- `src/modules/inventory/inventory.controller.ts`
- `src/modules/inventory/inventory.routes.ts`

Updated files:
- `src/db/schema/index.ts`
- `src/modules/organizations/organization.service.ts`
- `src/app.ts`

## Database
After copying files, from `backend` run:
```powershell
npm run db:generate
npm run db:migrate
```
Then execute `src/modules/inventory/INVENTORY_PERMISSIONS.sql` once against the same PostgreSQL database. This adds the new permission catalogue and grants the six inventory permissions to existing Organization Administrator system roles. The permission catalogue is also included in organization onboarding for organizations created after this batch.

## API routes
All routes require bearer authentication, active organization membership, and enabled `inventory` module.

- `GET /api/inventory/categories`
- `POST /api/inventory/categories`
- `PATCH /api/inventory/categories/:categoryId`
- `GET /api/inventory/units`
- `POST /api/inventory/units`
- `PATCH /api/inventory/units/:unitId`
- `GET /api/inventory/products`
- `POST /api/inventory/products`
- `GET /api/inventory/products/:productId`
- `PATCH /api/inventory/products/:productId`
- `GET /api/inventory/branches/:branchId/stock`
- `GET /api/inventory/branches/:branchId/stock/movements`
- `POST /api/inventory/branches/:branchId/stock/products/:productId/adjustments`

## Stock adjustment body
```json
{
  "direction": "in",
  "quantity": 10,
  "reason": "Initial stock count"
}
```
For a decrease, use `"direction": "out"`. Quantities allow up to three decimal places. The service rejects adjustments that would produce negative stock.

## Notes
- Product prices are stored as decimal currency amounts; quantities use three decimal places.
- Products, categories, and units are organization-scoped.
- Stock balances are branch-scoped.
- Stock is not automatically affected by POS, Procurement, returns, or transfers in this batch. Those integrations belong to later module batches.
- Existing system administrator roles receive inventory permissions through the SQL seed script. Other custom roles must be granted the new permissions through a later role-permission administration enhancement or database assignment.
- No product or stock data is deleted by archive operations; products are deactivated through `isActive`.
