# SAANE POS Batch 5.2 — Operations and Reconciliation

This batch extends the existing POS module. It does not add database tables or require a migration.

## Included
- Sales summary report: completed sales, voids, subtotal, discounts, tax, returns, net sales and voided value.
- Payment reconciliation by cash, M-Pesa, card and other, with refunds and net totals by method.
- Cashier performance report with sales, discounts, returns, void counts and register-session cash differences.
- Return/refund history with pagination and date filters.
- Complete receipt data including organization, branch, cashier, sale lines, payment records and returns.
- New permissions are added to organization onboarding and the existing POS permission SQL.

## API
All routes are under `/api/pos/branches/:branchId` and require authentication, organization context, POS module entitlement, branch access and the listed permission.

| Method | Path | Permission |
|---|---|---|
| GET | `/reports/sales?from=<ISO>&to=<ISO>` | `pos.reports.read` |
| GET | `/reports/cashiers?from=<ISO>&to=<ISO>` | `pos.reports.read` |
| GET | `/reconciliation/payments?from=<ISO>&to=<ISO>` | `pos.reconciliation.read` |
| GET | `/returns?from=<ISO>&to=<ISO>&page=1&limit=20` | `pos.returns.read` |
| GET | `/sales/:saleId/receipt` | `pos.receipts.read` |

Dates are optional ISO-8601 timestamps. If both are supplied, `from` must not be later than `to`.

## Apply
1. Extract the `src` folder into `D:\FULLSTACK\saane-business-platform\backend`, replacing the existing files.
2. No `db:generate` or `db:migrate` is needed because this batch adds no database schema.
3. Execute `src/modules/pos/POS_PERMISSIONS.sql` once against the database so existing organizations receive the new permissions. It is safe to rerun.

New organizations receive the permissions automatically during onboarding.

## Important boundaries
- Reconciliation is against the internal POS records only. It does not verify M-Pesa, bank or card-provider settlements.
- Receipt response supplies organization and branch contact details already stored in the system. It does not add logo upload, receipt-layout configuration or printer integration.
- Returns in Batch 5.1 are processed immediately and atomically. This batch reports them but does not introduce pending/approval states. A safe approval workflow must change the existing return transaction so stock, returned quantities and refund records are not applied before approval; this should be implemented as a dedicated workflow rather than a permission-only switch.
- No Finance journal entries are created; POS remains the owner of sales, payments and register records.
