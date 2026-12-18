# SAANE Phase 10 — Cross-module financial integration

This batch extends the existing Finance, POS, CRM and HR modules. It does not replace their existing APIs.

## Included
- Explicit, idempotent POS sale posting to the Finance general ledger.
- Separate POS return journals, including inventory/COGS reversal for quantities actually restocked.
- POS void reversal journals when the original sale was already posted.
- Paid HR payroll posting to the general ledger with gross salary expense, net payment and deductions payable.
- Accepted CRM quote conversion into a draft Finance invoice.
- Tenant and branch checks, module entitlement checks, financial-period checks and audit logging.
- A CRM quote stores its converted Finance invoice ID, preventing duplicate conversions.

## Install
Merge the included `src` directory into:

`D:\FULLSTACK\saane-business-platform\backend`

Then run from the backend directory:

```powershell
npm run db:generate
npm run db:migrate
```

Drizzle should generate a migration adding `crm_quotes.converted_invoice_id`, its tenant-scoped foreign key and uniqueness constraint.

## API additions

All endpoints require authentication, an active organization context, the Finance/CRM module as applicable, branch access and existing permission checks.

### POS to Finance
- `POST /api/finance/branches/:branchId/integrations/pos-sales/:saleId/post`
- `POST /api/finance/branches/:branchId/integrations/pos-returns/:returnId/post`
- `POST /api/finance/branches/:branchId/integrations/pos-voids/:saleId/post`

Post the original sale first, then its completed return(s). A voided sale is reversed only if its original sale journal exists. Repeated requests return the existing journal instead of creating duplicates.

Account mapping uses the existing Finance default chart:
- Cash receipts/refunds: `1000` Cash on Hand.
- M-Pesa/card/other receipts/refunds: `1010` Bank Accounts (clearing).
- Sales revenue/returns: `4000` Sales Revenue.
- Inventory: `1200` Inventory Asset.
- Cost of goods sold: `5000` Cost of Goods Sold.
- Tax: `2100` Tax Payable.

The POS module currently records tax as zero unless tax configuration is introduced later. Non-cash methods are posted to account `1010`; this is internal ledger posting, not a Safaricom, bank or card-provider settlement integration.

### HR payroll to Finance
- `POST /api/finance/branches/:branchId/integrations/payroll/:runId/post`

Body:

```json
{
  "paymentAccountId": "UUID_OF_ACTIVE_ASSET_ACCOUNT"
}
```

Only paid payroll runs can be posted. The selected asset account is credited for net pay, `6300` Salaries and Wages is debited for gross pay, and `2200` Other Liabilities is credited for payroll deductions. Payroll currency must match the organization's accounting currency.

### CRM quote to Finance invoice
- `POST /api/crm/branches/:branchId/quotes/:quoteId/convert-to-invoice`

Only accepted quotes can be converted. Conversion creates a **draft** Finance invoice, using account `4000` Sales Revenue for its invoice lines. Review and issue the invoice through the existing Finance invoice workflow. The quote retains its accepted status and records the linked invoice ID.

## Important boundaries
- Procurement already updates Inventory stock on goods receipts and supplier returns. Supplier invoices remain entered and posted through Finance's supplier-bill workflow; this batch does not create a second payable from a goods receipt.
- POS posting is explicit, not automatic at checkout. This avoids blocking sales when Finance is disabled or a financial period is closed.
- These integrations use the existing default chart of accounts. Organizations should review account mappings and clearing-account treatment with their accountant before live financial use.
- No external M-Pesa, card, payroll-bank or tax-authority integration is added.
