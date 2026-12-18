# SAANE Business Platform — Phase 6: Finance

This batch implements the backend Finance foundation as a coherent module. It is built on the uploaded source (`src(10).zip`), Drizzle/PostgreSQL schema and existing organization, branch, permission, module-entitlement and audit patterns.

## Included

- Organization chart of accounts with account types and normal balances.
- Default account catalogue initialized once per organization.
- Financial periods, overlap protection and period closing safeguards.
- Double-entry journal drafts and posting. Debits and credits must balance; posted journals are not editable through the API.
- General ledger, trial balance, income statement, balance sheet (including current earnings) and cash-flow summary.
- Expense recording with automatic balanced journal posting.
- Customer invoices, issue/posting, partial payments and accounts receivable tracking.
- Supplier bills, issue/posting, partial payments and accounts payable tracking. Supplier identity is currently captured as a name/reference; Procurement will own the supplier master and connect it in the later integration phase.
- Bank accounts linked to asset accounts, opening balance journal entries, bank-statement transaction records and reconciliation against posted ledger journals.
- Finance dashboard with trial balance totals, receivables, payables, recorded expenses and bank accounts.
- Tenant, branch, module, permission and audit enforcement.

## Install

1. Extract the ZIP into `D:\FULLSTACK\saane-business-platform\backend` and merge the `src` folder.
2. From the backend directory run:

```powershell
npm run db:generate
npm run db:migrate
```

3. Execute `src/modules/finance/FINANCE_PERMISSIONS.sql` once against the PostgreSQL database. This assigns Finance permissions to existing Organization Administrator roles. New organizations receive the permissions automatically.

No new npm dependencies are required.

## Initial setup

Ensure Finance is enabled for the organization, then call:

`POST /api/finance/setup`

```json
{
  "name": "FY 2027",
  "startDate": "2027-01-01",
  "endDate": "2027-12-31"
}
```

This idempotently creates any missing default accounts and creates the named financial period if it does not already exist. It does not overwrite existing account definitions or period dates.

## Main API

All endpoints require authentication, organization context, Finance module entitlement and the listed permission. Branch endpoints additionally enforce active branch access and branch-scoped permissions.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/finance/setup` | Initialize default accounts and first period |
| GET/POST | `/api/finance/accounts` | List/create chart of accounts |
| PATCH | `/api/finance/accounts/:accountId` | Update account name, description or active state |
| GET/POST | `/api/finance/periods` | List/create periods |
| POST | `/api/finance/periods/:periodId/close` | Close a period when no draft journals remain |
| POST | `/api/finance/branches/:branchId/journals` | Create a balanced journal draft |
| GET | `/api/finance/branches/:branchId/journals` | List branch journals (`from`, `to`) |
| GET | `/api/finance/branches/:branchId/journals/:journalId` | Journal and lines |
| POST | `/api/finance/branches/:branchId/journals/:journalId/post` | Post a draft journal |
| POST/GET | `/api/finance/branches/:branchId/expenses` | Record/list expenses |
| POST/GET | `/api/finance/branches/:branchId/invoices` | Create/list customer invoices |
| POST | `/api/finance/branches/:branchId/invoices/:invoiceId/issue` | Issue invoice and post receivable/revenue journal |
| POST | `/api/finance/branches/:branchId/invoices/:invoiceId/payments` | Record full/partial payment |
| POST/GET | `/api/finance/branches/:branchId/bills` | Create/list supplier bills |
| POST | `/api/finance/branches/:branchId/bills/:billId/issue` | Issue bill and post expense/payable journal |
| POST | `/api/finance/branches/:branchId/bills/:billId/payments` | Record full/partial bill payment |
| POST/GET | `/api/finance/branches/:branchId/bank-accounts` | Create/list bank accounts |
| POST/GET | `/api/finance/branches/:branchId/bank-accounts/:bankAccountId/transactions` | Record/list bank statement transactions |
| POST | `/api/finance/branches/:branchId/bank-accounts/:bankAccountId/transactions/:transactionId/reconcile` | Match a statement transaction to a posted journal |
| GET | `/api/finance/branches/:branchId/reports/trial-balance` | Trial balance (`from`, `to`) |
| GET | `/api/finance/branches/:branchId/reports/income-statement` | Income statement (`from`, `to`) |
| GET | `/api/finance/branches/:branchId/reports/balance-sheet` | Balance sheet (`to`) |
| GET | `/api/finance/branches/:branchId/reports/cash-flow` | Cash/bank ledger movement summary (`from`, `to`) |
| GET | `/api/finance/branches/:branchId/accounts/:accountId/ledger` | Account ledger (`from`, `to`) |
| GET | `/api/finance/branches/:branchId/dashboard` | Finance overview |

### Journal draft example

```json
{
  "branchId": "BRANCH_UUID",
  "periodId": "PERIOD_UUID",
  "entryDate": "2027-01-02",
  "description": "Owner capital contribution",
  "lines": [
    { "accountId": "CASH_ACCOUNT_UUID", "debit": 50000, "credit": 0 },
    { "accountId": "EQUITY_ACCOUNT_UUID", "debit": 0, "credit": 50000 }
  ]
}
```

Create the draft, review it, then call the `post` endpoint. Each line must contain a debit or credit, not both. Total debits must equal total credits.

### Expense example

```json
{
  "branchId": "BRANCH_UUID",
  "expenseDate": "2027-01-03",
  "payee": "Building landlord",
  "description": "January rent",
  "expenseAccountId": "RENT_EXPENSE_ACCOUNT_UUID",
  "paymentAccountId": "CASH_ACCOUNT_UUID",
  "amount": 25000,
  "paymentMethod": "cash"
}
```

### Important accounting boundaries

- Amounts are recorded in the organization's default currency. Invoice and bank-account currency must match it; multi-currency accounting and exchange-rate revaluation are not implemented.
- The default chart includes Cash on Hand, Bank Accounts, Accounts Receivable, Inventory Asset, Accounts Payable, Tax Payable, Owner Equity, Retained Earnings, Sales Revenue, Other Income, Cost of Goods Sold and operating expense accounts.
- Bank statement transactions are entered/imported manually. Reconciliation matches a statement row to a posted journal line on the linked bank GL account; there is no live bank feed.
- M-Pesa/card methods are recorded internally only. No Daraja, PayHero or bank-provider settlement API is connected.
- POS sales and returns are not yet auto-posted into Finance. That cross-module accounting integration belongs to the later platform integration phase; POS remains owner of checkout/sales and Finance remains owner of the general ledger.
- Supplier bills currently store supplier name/reference. Procurement will own supplier records and purchasing workflows and will integrate them with these Finance payables in the later integration phase.
- No tax authority filing, tax-rate engine, payroll posting or audited accounting certification is claimed by this implementation.
