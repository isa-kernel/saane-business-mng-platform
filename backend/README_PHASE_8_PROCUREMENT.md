# SAANE Phase 8 — Procurement

This batch adds the Procurement module to the existing backend. It uses the current Express 5, TypeScript, Drizzle, PostgreSQL, authentication, organization context, module entitlement, branch access, permission and audit patterns.

## Included

- Supplier directory: create, list, update, activate and deactivate.
- Purchase requisitions: draft creation/editing, submission, approval/rejection, cancellation and conversion into purchase orders.\n- Purchase orders: draft creation/editing, submission, approval/rejection, issue, cancellation and detail/history.
- Partial and complete goods receipts against issued purchase orders.
- Inventory integration: tracked products increase branch stock and create inventory movement records on receipt.
- Supplier returns: draft, submit, approve/reject, complete and cancel.
- Inventory integration: completing a supplier return deducts tracked stock with a non-negative stock guard and records a movement.
- Procurement dashboard: purchase order status totals, goods receipt count, supplier return status and active supplier count.
- Tenant and branch isolation, permission checks, self-approval prevention and audit events.
- Permission seeding for newly created organizations and SQL permission installation for existing organizations.

## Installation

1. Extract/merge the ZIP into `D:\FULLSTACK\saane-business-platform\backend`. Preserve the included paths under `src`.
2. From the backend directory run:

```powershell
npm run db:generate
npm run db:migrate
```

3. Execute `src/modules/procurement/PROCUREMENT_PERMISSIONS.sql` once against the database. This installs permissions for existing organizations and assigns them to existing system Organization Administrator roles.
4. Ensure Procurement is enabled for the organization in the organization module settings.

New organizations receive the Procurement permission catalogue automatically. The module registry already includes `procurement`; this batch does not add a duplicate module record.

## API

All endpoints require authentication, organization context and an enabled Procurement module.

### Suppliers

- `GET /api/procurement/suppliers?q=search`
- `POST /api/procurement/suppliers`
- `PATCH /api/procurement/suppliers/:supplierId`

Example supplier:

```json
{
  "code": "SUP-001",
  "name": "Example Supplies Ltd",
  "contactName": "Jane Doe",
  "email": "sales@example.com",
  "phone": "+254700000000",
  "taxNumber": null,
  "address": "Nairobi, Kenya",
  "paymentTermsDays": 30,
  "notes": null
}
```

### Purchase requisitions

- `GET /api/procurement/branches/:branchId/requisitions?page=1&limit=25&status=submitted`
- `POST /api/procurement/branches/:branchId/requisitions`
- `GET /api/procurement/branches/:branchId/requisitions/:requisitionId`
- `PATCH /api/procurement/branches/:branchId/requisitions/:requisitionId` — draft only
- `POST /api/procurement/branches/:branchId/requisitions/:requisitionId/submit`
- `POST /api/procurement/branches/:branchId/requisitions/:requisitionId/approve`
- `POST /api/procurement/branches/:branchId/requisitions/:requisitionId/reject`
- `POST /api/procurement/branches/:branchId/requisitions/:requisitionId/cancel`
- `POST /api/procurement/branches/:branchId/requisitions/:requisitionId/convert`

Example requisition:

```json
{
  "requestedDate": "2026-12-18",
  "requiredDate": "2026-12-22",
  "purpose": "Replenish fast-moving inventory",
  "lines": [
    {
      "productId": "PRODUCT_UUID",
      "description": "Product description",
      "quantity": 10,
      "estimatedUnitCost": 250
    }
  ]
}
```

Only approved requisitions can be converted. Conversion requires a supplier and currency and creates a draft purchase order using the requisition's estimated unit costs. The resulting purchase order still follows its own submission, approval and issue workflow. A requisition creator cannot approve their own request.

### Purchase orders

- `GET /api/procurement/branches/:branchId/purchase-orders?page=1&limit=25&status=draft`
- `POST /api/procurement/branches/:branchId/purchase-orders`
- `GET /api/procurement/branches/:branchId/purchase-orders/:orderId`
- `PATCH /api/procurement/branches/:branchId/purchase-orders/:orderId` — draft only
- `POST /api/procurement/branches/:branchId/purchase-orders/:orderId/submit`
- `POST /api/procurement/branches/:branchId/purchase-orders/:orderId/approve`
- `POST /api/procurement/branches/:branchId/purchase-orders/:orderId/reject`
- `POST /api/procurement/branches/:branchId/purchase-orders/:orderId/issue`
- `POST /api/procurement/branches/:branchId/purchase-orders/:orderId/cancel`

Example purchase order:

```json
{
  "supplierId": "SUPPLIER_UUID",
  "orderDate": "2026-12-18",
  "expectedDate": "2026-12-22",
  "currency": "KES",
  "notes": "December replenishment",
  "lines": [
    {
      "productId": "PRODUCT_UUID",
      "description": "Product description",
      "quantity": 10,
      "unitCost": 250,
      "discountAmount": 0,
      "taxAmount": 0
    }
  ]
}
```

Approval is separate from issuing. A purchase order creator cannot approve their own order. Goods cannot be received until the order has been issued.

### Goods receipts

- `POST /api/procurement/branches/:branchId/purchase-orders/:orderId/receipts`
- `GET /api/procurement/branches/:branchId/receipts?page=1&limit=25`

Example receipt:

```json
{
  "receivedDate": "2026-12-18",
  "deliveryNote": "DN-1001",
  "notes": null,
  "lines": [
    {
      "purchaseOrderLineId": "PURCHASE_ORDER_LINE_UUID",
      "quantityReceived": 6
    }
  ]
}
```

Receipts are partial or full. The backend prevents receiving more than the outstanding ordered quantity. Each tracked product receipt increases stock in the destination branch and writes an inventory movement. Non-stock-tracked products do not create stock balances or movements.

### Supplier returns

- `POST /api/procurement/branches/:branchId/supplier-returns`
- `POST /api/procurement/branches/:branchId/supplier-returns/:returnId/submit`
- `POST /api/procurement/branches/:branchId/supplier-returns/:returnId/approve`
- `POST /api/procurement/branches/:branchId/supplier-returns/:returnId/reject`
- `POST /api/procurement/branches/:branchId/supplier-returns/:returnId/complete`
- `POST /api/procurement/branches/:branchId/supplier-returns/:returnId/cancel`

Supplier returns require approval before completion. The creator cannot approve their own return. Completion deducts tracked inventory atomically and fails if sufficient stock is unavailable.

### Dashboard

- `GET /api/procurement/branches/:branchId/dashboard`

## Important accounting boundary

Procurement updates Inventory stock and movement history. It does not automatically create Finance bills or accounting journals in this batch. The current Finance supplier-bill model is expense-account based; treating received inventory as an ordinary expense would misstate inventory asset accounting. The correct purchase receipt, supplier liability and payment posting will be implemented in the cross-module integration phase.

Supplier invoices, external vendor portals, email delivery and live supplier integrations are not represented as completed functionality.

## Files

- `src/db/schema/procurement.ts`
- `src/db/schema/index.ts`
- `src/modules/procurement/*`
- `src/modules/organizations/organization.service.ts`
- `src/app.ts`
