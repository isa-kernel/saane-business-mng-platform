# SAANE POS — Batch 5.3: Advanced Operations

This batch extends the existing POS module with branch receipt settings and an approval-based return workflow.

## Installation

1. Extract the ZIP into `D:\FULLSTACK\saane-business-platform\backend`, merging the `src` folder.
2. From the backend directory run:
   - `npm run db:generate`
   - `npm run db:migrate`
3. Execute `src/modules/pos/POS_PERMISSIONS.sql` once against the database.

The migration adds `pos_receipt_settings` and approval metadata/status support to `pos_returns`. Existing return records remain `completed`.

## New API endpoints

All endpoints require authentication, organization context, an active POS module, and branch access.

### Receipt settings

- `GET /api/pos/branches/:branchId/receipt-settings`
  - Permission: `pos.receipts.read`
- `PUT /api/pos/branches/:branchId/receipt-settings`
  - Permission: `pos.receipts.manage`

Example body:

```json
{
  "displayName": "SAANE Store",
  "address": "Branch address",
  "phone": "+254700000000",
  "email": "store@example.com",
  "website": "https://example.com",
  "logoUrl": "https://example.com/logo.png",
  "footer": "Thank you for shopping with us.",
  "showTaxBreakdown": true
}
```

Fields other than `showTaxBreakdown` may be omitted or set to `null`. A missing settings record means the receipt can use the existing organization and branch details as fallback. The existing sale receipt endpoint now includes `receiptSettings`.

### Return approvals

- `POST /api/pos/branches/:branchId/sales/:saleId/returns`
  - Permission: `pos.returns.manage`
  - Now creates a `pending` return request. It reserves returned quantities but does not change stock or issue the refund yet.
- `POST /api/pos/branches/:branchId/returns/:returnId/decision`
  - Permission: `pos.returns.approve`

Approve example:

```json
{
  "decision": "approve",
  "note": "Return inspected and approved",
  "registerSessionId": "OPEN_REGISTER_SESSION_UUID"
}
```

For a cash refund, `registerSessionId` is required and must belong to an open register session operated by the approving user at that branch. For M-Pesa, card, or other refunds, it may be omitted.

Reject example:

```json
{
  "decision": "reject",
  "note": "Returned item does not meet the return policy"
}
```

The requester cannot approve or reject their own return. Rejection releases reserved quantities. Approval updates the sale's returned totals/status, records inventory restock movements where requested, and records cash-out for cash refunds. Non-cash refunds are recorded internally; no external provider refund is initiated.

## Existing endpoints

All Batch 5.1 and 5.2 endpoints remain mounted. The sale receipt endpoint includes the configured receipt settings. Return history includes pending, completed, and rejected requests. Payment reconciliation includes only completed refunds.

## Important behavior

- Inventory remains the source of truth for stock.
- A pending return reserves quantities to prevent duplicate return requests.
- Stock is restocked only after approval and only for lines marked for restocking.
- Cash refund is recorded as a register cash-out only when approved.
- Return approval is separated from the requester's identity.
- Receipt settings are branch-specific and do not overwrite organization or branch master data.
