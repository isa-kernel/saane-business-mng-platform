import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireOrganizationContext } from "../../middleware/organization.middleware";
import { requireModule } from "../../middleware/module.middleware";
import { requireInventoryBranchAccess, requireInventoryPermission } from "../../middleware/inventory.middleware";
import * as c from "./finance.controller";
export const financeRouter=Router();
financeRouter.use(authenticate,requireOrganizationContext,requireModule("finance"));
financeRouter.post("/setup",requireInventoryPermission("finance.accounts.manage"),c.initializeHandler);
financeRouter.get("/accounts",requireInventoryPermission("finance.accounts.read"),c.accountsHandler);
financeRouter.post("/accounts",requireInventoryPermission("finance.accounts.manage"),c.createAccountHandler);
financeRouter.patch("/accounts/:accountId",requireInventoryPermission("finance.accounts.manage"),c.updateAccountHandler);
financeRouter.get("/periods",requireInventoryPermission("finance.journals.read"),c.periodsHandler);
financeRouter.post("/periods",requireInventoryPermission("finance.periods.manage"),c.createPeriodHandler);
financeRouter.post("/periods/:periodId/close",requireInventoryPermission("finance.periods.manage"),c.closePeriodHandler);
financeRouter.post("/branches/:branchId/journals",requireInventoryBranchAccess,requireInventoryPermission("finance.journals.manage"),c.createJournalHandler);
financeRouter.get("/branches/:branchId/journals",requireInventoryBranchAccess,requireInventoryPermission("finance.journals.read"),c.journalsHandler);
financeRouter.get("/branches/:branchId/journals/:journalId",requireInventoryBranchAccess,requireInventoryPermission("finance.journals.read"),c.journalHandler);
financeRouter.post("/branches/:branchId/journals/:journalId/post",requireInventoryBranchAccess,requireInventoryPermission("finance.journals.manage"),c.postJournalHandler);
financeRouter.post("/branches/:branchId/expenses",requireInventoryBranchAccess,requireInventoryPermission("finance.expenses.manage"),c.createExpenseHandler);
financeRouter.get("/branches/:branchId/expenses",requireInventoryBranchAccess,requireInventoryPermission("finance.expenses.read"),c.expensesHandler);
financeRouter.post("/branches/:branchId/invoices",requireInventoryBranchAccess,requireInventoryPermission("finance.invoices.manage"),c.createInvoiceHandler);
financeRouter.get("/branches/:branchId/invoices",requireInventoryBranchAccess,requireInventoryPermission("finance.invoices.read"),c.invoicesHandler);
financeRouter.get("/branches/:branchId/invoices/:invoiceId",requireInventoryBranchAccess,requireInventoryPermission("finance.invoices.read"),c.invoiceDetailHandler);
financeRouter.post("/branches/:branchId/invoices/:invoiceId/issue",requireInventoryBranchAccess,requireInventoryPermission("finance.invoices.manage"),c.issueInvoiceHandler);
financeRouter.post("/branches/:branchId/invoices/:invoiceId/payments",requireInventoryBranchAccess,requireInventoryPermission("finance.invoices.manage"),c.invoicePaymentHandler);
financeRouter.post("/branches/:branchId/bills",requireInventoryBranchAccess,requireInventoryPermission("finance.bills.manage"),c.createBillHandler);
financeRouter.get("/branches/:branchId/bills",requireInventoryBranchAccess,requireInventoryPermission("finance.bills.read"),c.billsHandler);
financeRouter.post("/branches/:branchId/bills/:billId/issue",requireInventoryBranchAccess,requireInventoryPermission("finance.bills.manage"),c.issueBillHandler);
financeRouter.post("/branches/:branchId/bills/:billId/payments",requireInventoryBranchAccess,requireInventoryPermission("finance.bills.manage"),c.billPaymentHandler);
financeRouter.post("/branches/:branchId/bank-accounts",requireInventoryBranchAccess,requireInventoryPermission("finance.banking.manage"),c.createBankAccountHandler);
financeRouter.get("/branches/:branchId/bank-accounts",requireInventoryBranchAccess,requireInventoryPermission("finance.banking.read"),c.bankAccountsHandler);
financeRouter.post("/branches/:branchId/bank-accounts/:bankAccountId/transactions",requireInventoryBranchAccess,requireInventoryPermission("finance.banking.manage"),c.createBankTransactionHandler);
financeRouter.get("/branches/:branchId/bank-accounts/:bankAccountId/transactions",requireInventoryBranchAccess,requireInventoryPermission("finance.banking.read"),c.bankTransactionsHandler);
financeRouter.post("/branches/:branchId/bank-accounts/:bankAccountId/transactions/:transactionId/reconcile",requireInventoryBranchAccess,requireInventoryPermission("finance.reconciliation.manage"),c.reconcileBankTransactionHandler);
financeRouter.get("/branches/:branchId/reports/consolidated",requireInventoryBranchAccess,requireInventoryPermission("finance.reports.read"),c.consolidatedReportHandler);
financeRouter.get("/branches/:branchId/reports/:report",requireInventoryBranchAccess,requireInventoryPermission("finance.reports.read"),c.reportsHandler);
financeRouter.get("/branches/:branchId/accounts/:accountId/ledger",requireInventoryBranchAccess,requireInventoryPermission("finance.reports.read"),c.ledgerHandler);
financeRouter.get("/branches/:branchId/dashboard",requireInventoryBranchAccess,requireInventoryPermission("finance.dashboard.read"),c.dashboardHandler);

// Cross-module posting is explicit and idempotent; it never silently duplicates journals.
financeRouter.post("/branches/:branchId/integrations/pos-sales/:saleId/post",requireInventoryBranchAccess,requireInventoryPermission("finance.journals.manage"),c.postPosSaleIntegrationHandler);
financeRouter.post("/branches/:branchId/integrations/pos-returns/:returnId/post",requireInventoryBranchAccess,requireInventoryPermission("finance.journals.manage"),c.postPosReturnIntegrationHandler);
financeRouter.post("/branches/:branchId/integrations/payroll/:runId/post",requireInventoryBranchAccess,requireInventoryPermission("finance.journals.manage"),c.postPayrollIntegrationHandler);

financeRouter.post("/branches/:branchId/integrations/pos-voids/:saleId/post",requireInventoryBranchAccess,requireInventoryPermission("finance.journals.manage"),c.postPosVoidIntegrationHandler);

