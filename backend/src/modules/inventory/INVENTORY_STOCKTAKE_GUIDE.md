# Inventory Stocktakes — Batch 4.2

## Purpose
Stocktakes let an authorized user record physical counts for a branch and reconcile the stock balance when the count is posted.

## Workflow
1. Create a draft stocktake with the product IDs and physical quantities counted.
2. The system snapshots each product's current branch stock when the draft is created.
3. Review the draft and correct any counted quantities if necessary.
4. Post the stocktake.
5. The system compares each current stock balance with the original snapshot. If any balance changed after the count began, posting is rejected and the user must create a fresh stocktake.
6. For each non-zero variance, the system updates the branch stock balance and records an immutable stock movement.
7. The stocktake becomes posted and cannot be edited or posted again.

## API
All endpoints require authentication, organization context, the Inventory module enabled, branch access, and the appropriate existing Inventory permission.

- `GET /api/inventory/branches/:branchId/stocktakes`
- `POST /api/inventory/branches/:branchId/stocktakes`
- `GET /api/inventory/branches/:branchId/stocktakes/:stocktakeId`
- `PATCH /api/inventory/branches/:branchId/stocktakes/:stocktakeId/lines/:lineId`
- `POST /api/inventory/branches/:branchId/stocktakes/:stocktakeId/post`

### Create example
```json
{
  "notes": "December physical count",
  "items": [
    { "productId": "PRODUCT_UUID_1", "countedQuantity": 18 },
    { "productId": "PRODUCT_UUID_2", "countedQuantity": 4.5 }
  ]
}
```

The product IDs above are placeholders. Use real product IDs from your organization's Inventory catalogue.

### Posting behavior
- Stock quantities use three decimal places.
- A positive variance increases stock; a negative variance decreases stock.
- A zero variance does not create a movement.
- Stock cannot become negative because counted quantities are validated as non-negative.
- All stock updates, movement records, and audit records are committed in one database transaction.
- Posting fails if stock changed after the count was started, preventing stale counts from overwriting newer sales, receipts, or adjustments.

## Permission model
This batch reuses the existing `inventory.stock.read` and `inventory.stock.adjust` permissions. Organization Administrators already receive them through the Inventory permission setup from Batch 4.1. No additional permission seed is required.
