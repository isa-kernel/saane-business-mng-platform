import { and, asc, desc, eq, gte, lte, sql, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "../../db/client";
import { auditLogs, branches, organizations, financeAccounts, financeBankAccounts, financeBankTransactions, financeExpenses, financeBills, financeBillPayments, financeInvoiceLines, financeInvoicePayments, financeInvoices, financeJournalLines, financeJournals, financePeriods, modules, organizationModules, posSales, posSalePayments, posSaleLines, posReturns, posReturnLines, inventoryProducts, hrPayrollRuns } from "../../db/schema";

export class FinanceError extends Error {
  constructor(message: string, public readonly statusCode: number, public readonly code: string) { super(message); this.name = "FinanceError"; }
}
export interface FinanceContext { organizationId: string; userId: string; ipAddress: string | null; userAgent: string | null; }
type FinanceLineInput = { accountId: string; description?: string; debit: number; credit: number };

async function audit(tx: any, context: FinanceContext, action: string, entityType: string, entityId: string, values: unknown, branchId?: string) {
  const [module] = await tx.select({ id: modules.id }).from(modules).where(eq(modules.key, "finance")).limit(1);
  await tx.insert(auditLogs).values({ organizationId: context.organizationId, userId: context.userId, branchId: branchId ?? null, moduleId: module?.id ?? null, action, entityType, entityId, newValues: values as object, metadata: { source: "finance" }, outcome: "success", ipAddress: context.ipAddress, userAgent: context.userAgent });
}
function money(value: number) { return Number(value.toFixed(2)); }
function number(value: string | number | null | undefined) { return Number(value ?? 0); }
function makeNumber(prefix: string, id: string) { return `${prefix}-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${id.slice(0, 8).toUpperCase()}`; }

const DEFAULT_ACCOUNTS = [
  ["1000", "Cash on Hand", "asset", "debit"], ["1010", "Bank Accounts", "asset", "debit"], ["1100", "Accounts Receivable", "asset", "debit"], ["1200", "Inventory Asset", "asset", "debit"], ["1500", "Equipment and Fixed Assets", "asset", "debit"],
  ["2000", "Accounts Payable", "liability", "credit"], ["2100", "Tax Payable", "liability", "credit"], ["2200", "Other Liabilities", "liability", "credit"], ["3000", "Owner Equity", "equity", "credit"], ["3100", "Retained Earnings", "equity", "credit"],
  ["4000", "Sales Revenue", "revenue", "credit"], ["4100", "Other Income", "revenue", "credit"], ["5000", "Cost of Goods Sold", "expense", "debit"], ["6000", "Operating Expenses", "expense", "debit"], ["6100", "Rent Expense", "expense", "debit"], ["6200", "Utilities Expense", "expense", "debit"], ["6300", "Salaries and Wages", "expense", "debit"], ["6400", "Transport Expense", "expense", "debit"], ["6500", "Bank Charges", "expense", "debit"],
] as const;

export async function initializeFinance(context: FinanceContext, input: { periodName: string; startDate: string; endDate: string }) {
  return db.transaction(async (tx) => {
    const existing = await tx.select({ id: financeAccounts.id, code: financeAccounts.code }).from(financeAccounts).where(eq(financeAccounts.organizationId, context.organizationId));
    const codes = new Set(existing.map((a: { code: string }) => a.code));
    const missing = DEFAULT_ACCOUNTS.filter(a => !codes.has(a[0]));
    if (missing.length) await tx.insert(financeAccounts).values(missing.map(a => ({ organizationId: context.organizationId, code: a[0], name: a[1], accountType: a[2], normalBalance: a[3], isSystem: true })));
    const [period] = await tx.select().from(financePeriods).where(and(eq(financePeriods.organizationId, context.organizationId), eq(financePeriods.name, input.periodName))).limit(1);
    let result = period;
    if (!period) [result] = await tx.insert(financePeriods).values({ organizationId: context.organizationId, name: input.periodName, startDate: input.startDate, endDate: input.endDate }).returning();
    await audit(tx, context, "finance.initialized", "finance_setup", context.organizationId, { createdAccounts: missing.length, period: result });
    return { accountsCreated: missing.length, accounts: await tx.select().from(financeAccounts).where(eq(financeAccounts.organizationId, context.organizationId)).orderBy(asc(financeAccounts.code)), period: result };
  });
}
export async function listAccounts(organizationId: string) { return db.select().from(financeAccounts).where(eq(financeAccounts.organizationId, organizationId)).orderBy(asc(financeAccounts.code)); }
export async function createAccount(context: FinanceContext, input: { code: string; name: string; accountType: string; normalBalance: string; description?: string }) {
  try { return await db.transaction(async tx => { const [row] = await tx.insert(financeAccounts).values({ organizationId: context.organizationId, ...input }).returning(); await audit(tx, context, "finance.account.created", "finance_account", row.id, row); return row; }); }
  catch (e) { if (typeof e === "object" && e && "code" in e && e.code === "23505") throw new FinanceError("An account with this code already exists.", 409, "ACCOUNT_CODE_EXISTS"); throw e; }
}
export async function updateAccount(context: FinanceContext, accountId: string, input: { name?: string; description?: string; isActive?: boolean }) {
  return db.transaction(async tx => { const [old] = await tx.select().from(financeAccounts).where(and(eq(financeAccounts.id, accountId), eq(financeAccounts.organizationId, context.organizationId))).limit(1); if (!old) throw new FinanceError("Account not found.", 404, "ACCOUNT_NOT_FOUND"); if (old.isSystem && input.isActive === false) throw new FinanceError("System accounts cannot be deactivated.", 409, "SYSTEM_ACCOUNT_PROTECTED"); const [row] = await tx.update(financeAccounts).set({ ...input, updatedAt: new Date() }).where(and(eq(financeAccounts.id, accountId), eq(financeAccounts.organizationId, context.organizationId))).returning(); await audit(tx, context, "finance.account.updated", "finance_account", accountId, input); return row; });
}
export async function listPeriods(organizationId: string) { return db.select().from(financePeriods).where(eq(financePeriods.organizationId, organizationId)).orderBy(asc(financePeriods.startDate)); }
export async function createPeriod(context: FinanceContext, input: { name: string; startDate: string; endDate: string }) {
  return db.transaction(async tx => { const overlap = await tx.select({ id: financePeriods.id }).from(financePeriods).where(and(eq(financePeriods.organizationId, context.organizationId), lte(financePeriods.startDate, input.endDate), gte(financePeriods.endDate, input.startDate))).limit(1); if (overlap.length) throw new FinanceError("This financial period overlaps an existing period.", 409, "PERIOD_OVERLAP"); const [row] = await tx.insert(financePeriods).values({ organizationId: context.organizationId, ...input }).returning(); await audit(tx, context, "finance.period.created", "finance_period", row.id, row); return row; });
}
export async function closePeriod(context: FinanceContext, periodId: string) {
  return db.transaction(async tx => { const [period] = await tx.select().from(financePeriods).where(and(eq(financePeriods.id, periodId), eq(financePeriods.organizationId, context.organizationId))).limit(1); if (!period) throw new FinanceError("Financial period not found.", 404, "PERIOD_NOT_FOUND"); if (period.status === "closed") throw new FinanceError("This period is already closed.", 409, "PERIOD_ALREADY_CLOSED"); const drafts = await tx.select({ id: financeJournals.id }).from(financeJournals).where(and(eq(financeJournals.organizationId, context.organizationId), eq(financeJournals.periodId, periodId), eq(financeJournals.status, "draft"))).limit(1); if (drafts.length) throw new FinanceError("Post or remove all draft journals before closing this period.", 409, "PERIOD_HAS_DRAFT_JOURNALS"); const [row] = await tx.update(financePeriods).set({ status: "closed", closedAt: new Date(), closedBy: context.userId }).where(eq(financePeriods.id, periodId)).returning(); await audit(tx, context, "finance.period.closed", "finance_period", periodId, row); return row; });
}
async function validateBranch(tx: any, organizationId: string, branchId: string) { const [b] = await tx.select({ id: branches.id }).from(branches).where(and(eq(branches.id, branchId), eq(branches.organizationId, organizationId), eq(branches.status, "active"))).limit(1); if (!b) throw new FinanceError("Active branch not found in this organization.", 404, "BRANCH_NOT_FOUND"); }
async function getOpenPeriod(tx: any, organizationId: string, periodId: string, entryDate: string) { const [p] = await tx.select().from(financePeriods).where(and(eq(financePeriods.id, periodId), eq(financePeriods.organizationId, organizationId), eq(financePeriods.status, "open"))).limit(1); if (!p || entryDate < p.startDate || entryDate > p.endDate) throw new FinanceError("Select an open financial period containing the entry date.", 400, "INVALID_FINANCIAL_PERIOD"); return p; }
async function createJournalTx(tx: any, context: FinanceContext, input: { branchId: string; periodId: string; entryDate: string; description: string; lines: FinanceLineInput[]; sourceType?: string; sourceId?: string }) {
  await validateBranch(tx, context.organizationId, input.branchId); await getOpenPeriod(tx, context.organizationId, input.periodId, input.entryDate);
  const debit = money(input.lines.reduce((s, l) => s + l.debit, 0)), credit = money(input.lines.reduce((s, l) => s + l.credit, 0)); if (debit <= 0 || Math.abs(debit - credit) > 0.009) throw new FinanceError("Journal debits and credits must balance and be greater than zero.", 400, "JOURNAL_NOT_BALANCED");
  const accountIds = [...new Set(input.lines.map(l => l.accountId))]; const found = await tx.select({ id: financeAccounts.id, isActive: financeAccounts.isActive }).from(financeAccounts).where(and(eq(financeAccounts.organizationId, context.organizationId), inArray(financeAccounts.id, accountIds))); if (found.length !== accountIds.length || found.some((a: any) => !a.isActive)) throw new FinanceError("Every journal account must be active and belong to this organization.", 400, "INVALID_JOURNAL_ACCOUNT");
  const id = randomUUID(); const journalNumber = makeNumber("JRN", id);
  const [journal] = await tx.insert(financeJournals).values({ id, organizationId: context.organizationId, branchId: input.branchId, periodId: input.periodId, journalNumber, entryDate: input.entryDate, description: input.description, sourceType: input.sourceType ?? "manual", sourceId: input.sourceId ?? null, status: "draft", totalDebit: debit.toFixed(2), totalCredit: credit.toFixed(2), createdBy: context.userId }).returning();
  await tx.insert(financeJournalLines).values(input.lines.map(l => ({ organizationId: context.organizationId, journalId: journal.id, accountId: l.accountId, description: l.description ?? null, debit: l.debit.toFixed(2), credit: l.credit.toFixed(2) })));
  return journal;
}
export async function createJournal(context: FinanceContext, input: { branchId: string; periodId: string; entryDate: string; description: string; lines: FinanceLineInput[] }) { return db.transaction(async tx => { const row = await createJournalTx(tx, context, input); await audit(tx, context, "finance.journal.created", "finance_journal", row.id, row, input.branchId); return row; }); }
export async function postJournal(context: FinanceContext, journalId: string, branchId: string) { return db.transaction(async tx => { const [j] = await tx.select().from(financeJournals).where(and(eq(financeJournals.id, journalId), eq(financeJournals.organizationId, context.organizationId), eq(financeJournals.branchId, branchId))).limit(1); if (!j) throw new FinanceError("Journal not found.", 404, "JOURNAL_NOT_FOUND"); if (j.status !== "draft") throw new FinanceError("Only draft journals can be posted.", 409, "JOURNAL_NOT_DRAFT"); await getOpenPeriod(tx, context.organizationId, j.periodId, j.entryDate); const [updated] = await tx.update(financeJournals).set({ status: "posted", postedBy: context.userId, postedAt: new Date(), updatedAt: new Date() }).where(eq(financeJournals.id, journalId)).returning(); await audit(tx, context, "finance.journal.posted", "finance_journal", journalId, updated, j.branchId); return updated; }); }
export async function listJournals(organizationId: string, branchId: string, from?: string, to?: string) { const f = [eq(financeJournals.organizationId, organizationId), eq(financeJournals.branchId, branchId)]; if (from) f.push(gte(financeJournals.entryDate, from)); if (to) f.push(lte(financeJournals.entryDate, to)); return db.select().from(financeJournals).where(and(...f)).orderBy(desc(financeJournals.entryDate), desc(financeJournals.createdAt)); }
export async function getJournal(organizationId: string, journalId: string, branchId: string) { const [journal] = await db.select().from(financeJournals).where(and(eq(financeJournals.id, journalId), eq(financeJournals.organizationId, organizationId), eq(financeJournals.branchId, branchId))).limit(1); if (!journal) throw new FinanceError("Journal not found.", 404, "JOURNAL_NOT_FOUND"); const lines = await db.select({ id: financeJournalLines.id, accountId: financeJournalLines.accountId, accountCode: financeAccounts.code, accountName: financeAccounts.name, description: financeJournalLines.description, debit: financeJournalLines.debit, credit: financeJournalLines.credit }).from(financeJournalLines).innerJoin(financeAccounts, and(eq(financeAccounts.organizationId, financeJournalLines.organizationId), eq(financeAccounts.id, financeJournalLines.accountId))).where(and(eq(financeJournalLines.organizationId, organizationId), eq(financeJournalLines.journalId, journalId))); return { ...journal, lines }; }

export async function createExpense(context: FinanceContext, input: any) { return db.transaction(async tx => { await validateBranch(tx, context.organizationId, input.branchId); const [expenseAccount] = await tx.select().from(financeAccounts).where(and(eq(financeAccounts.id, input.expenseAccountId), eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.accountType, "expense"), eq(financeAccounts.isActive, true))).limit(1); const [paymentAccount] = await tx.select().from(financeAccounts).where(and(eq(financeAccounts.id, input.paymentAccountId), eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.isActive, true))).limit(1); if (!expenseAccount || !paymentAccount) throw new FinanceError("Select an active expense account and payment account from this organization.", 400, "INVALID_EXPENSE_ACCOUNT"); const [period] = await tx.select().from(financePeriods).where(and(eq(financePeriods.organizationId, context.organizationId), eq(financePeriods.status, "open"), lte(financePeriods.startDate, input.expenseDate), gte(financePeriods.endDate, input.expenseDate))).limit(1); if (!period) throw new FinanceError("No open financial period contains this expense date.", 400, "NO_OPEN_PERIOD"); const expenseId = crypto.randomUUID(); const journal = await createJournalTx(tx, context, { branchId: input.branchId, periodId: period.id, entryDate: input.expenseDate, description: `Expense: ${input.description}`, sourceType: "expense", sourceId: expenseId, lines: [{ accountId: input.expenseAccountId, debit: input.amount, credit: 0, description: input.description }, { accountId: input.paymentAccountId, debit: 0, credit: input.amount, description: input.description }] }); await tx.update(financeJournals).set({ status: "posted", postedBy: context.userId, postedAt: new Date() }).where(eq(financeJournals.id, journal.id)); const [row] = await tx.insert(financeExpenses).values({ id: expenseId, organizationId: context.organizationId, branchId: input.branchId, expenseNumber: makeNumber("EXP", expenseId), expenseDate: input.expenseDate, payee: input.payee, description: input.description, expenseAccountId: input.expenseAccountId, paymentAccountId: input.paymentAccountId, amount: input.amount.toFixed(2), paymentMethod: input.paymentMethod, reference: input.reference ?? null, journalId: journal.id, createdBy: context.userId }).returning(); await audit(tx, context, "finance.expense.created", "finance_expense", row.id, row, input.branchId); return row; }); }
export async function listExpenses(orgId: string, branchId: string, from?: string, to?: string) { const f = [eq(financeExpenses.organizationId, orgId), eq(financeExpenses.branchId, branchId)]; if (from) f.push(gte(financeExpenses.expenseDate, from)); if (to) f.push(lte(financeExpenses.expenseDate, to)); return db.select().from(financeExpenses).where(and(...f)).orderBy(desc(financeExpenses.expenseDate)); }

export async function createInvoice(context: FinanceContext, input: any) { return db.transaction(async tx => { await validateBranch(tx, context.organizationId, input.branchId); const [organization] = await tx.select({ defaultCurrency: organizations.defaultCurrency }).from(organizations).where(eq(organizations.id, context.organizationId)).limit(1); if (organization && input.currency !== organization.defaultCurrency) throw new FinanceError("Invoices must use the organization default currency until multi-currency accounting is implemented.", 400, "CURRENCY_MISMATCH"); const subtotal = money(input.lines.reduce((s: any, l: any) => s + l.quantity * l.unitPrice, 0)); const lineDiscount = money(input.lines.reduce((s: any, l: any) => s + l.discountAmount, 0)); const lineTax = money(input.lines.reduce((s: any, l: any) => s + l.taxAmount, 0)); const discount = money(input.discountTotal + lineDiscount); const tax = money(input.taxTotal + lineTax); const total = money(subtotal - discount + tax); if (total <= 0 || discount > subtotal) throw new FinanceError("Invoice total must be positive and discounts cannot exceed subtotal.", 400, "INVALID_INVOICE_TOTAL"); const [invoice] = await tx.insert(financeInvoices).values({ organizationId: context.organizationId, branchId: input.branchId, invoiceNumber: input.invoiceNumber, customerName: input.customerName, customerEmail: input.customerEmail ?? null, customerPhone: input.customerPhone ?? null, issueDate: input.issueDate, dueDate: input.dueDate, currency: input.currency, subtotal: subtotal.toFixed(2), discountTotal: discount.toFixed(2), taxTotal: tax.toFixed(2), total: total.toFixed(2), notes: input.notes ?? null, createdBy: context.userId }).returning(); const lines = input.lines.map((l: any) => ({ organizationId: context.organizationId, invoiceId: invoice.id, description: l.description, quantity: l.quantity.toFixed(3), unitPrice: l.unitPrice.toFixed(2), discountAmount: l.discountAmount.toFixed(2), taxAmount: l.taxAmount.toFixed(2), lineTotal: money(l.quantity * l.unitPrice - l.discountAmount + l.taxAmount).toFixed(2), revenueAccountId: l.revenueAccountId })); for (const l of lines) { const [a] = await tx.select({ id: financeAccounts.id, accountType: financeAccounts.accountType, isActive: financeAccounts.isActive }).from(financeAccounts).where(and(eq(financeAccounts.id, l.revenueAccountId), eq(financeAccounts.organizationId, context.organizationId))).limit(1); if (!a || a.accountType !== "revenue" || !a.isActive) throw new FinanceError("Invoice lines must use active revenue accounts.", 400, "INVALID_REVENUE_ACCOUNT"); } await tx.insert(financeInvoiceLines).values(lines); await audit(tx, context, "finance.invoice.created", "finance_invoice", invoice.id, invoice, input.branchId); return invoice; }); }
export async function issueInvoice(context: FinanceContext, invoiceId: string, branchId: string) { return db.transaction(async tx => { const [inv] = await tx.select().from(financeInvoices).where(and(eq(financeInvoices.id, invoiceId), eq(financeInvoices.organizationId, context.organizationId), eq(financeInvoices.branchId, branchId))).limit(1); if (!inv) throw new FinanceError("Invoice not found.", 404, "INVOICE_NOT_FOUND"); if (inv.status !== "draft") throw new FinanceError("Only draft invoices can be issued.", 409, "INVOICE_NOT_DRAFT"); const [period] = await tx.select().from(financePeriods).where(and(eq(financePeriods.organizationId, context.organizationId), eq(financePeriods.status, "open"), lte(financePeriods.startDate, inv.issueDate), gte(financePeriods.endDate, inv.issueDate))).limit(1); if (!period) throw new FinanceError("No open financial period contains the invoice issue date.", 400, "NO_OPEN_PERIOD"); const lines = await tx.select().from(financeInvoiceLines).where(and(eq(financeInvoiceLines.organizationId, context.organizationId), eq(financeInvoiceLines.invoiceId, invoiceId))); const grouped = new Map<string, number>(); for (const l of lines) grouped.set(l.revenueAccountId, (grouped.get(l.revenueAccountId) ?? 0) + money(number(l.quantity) * number(l.unitPrice) - number(l.discountAmount))); const baseRevenue = Array.from(grouped.values()).reduce((sum, value) => sum + value, 0); let discountRemaining = number(inv.discountTotal); let revenueIndex = 0; for (const [accountId, amount] of grouped.entries()) { revenueIndex += 1; const discountShare = revenueIndex === grouped.size ? discountRemaining : money(baseRevenue > 0 ? number(inv.discountTotal) * amount / baseRevenue : 0); discountRemaining = money(discountRemaining - discountShare); grouped.set(accountId, money(amount - discountShare)); } const ar = (await tx.select({ id: financeAccounts.id }).from(financeAccounts).where(and(eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.code, "1100"))).limit(1))[0]; if (!ar) throw new FinanceError("Accounts Receivable system account is missing. Run Finance setup.", 409, "AR_ACCOUNT_MISSING"); const journalLines: FinanceLineInput[] = [{ accountId: ar.id, debit: number(inv.total), credit: 0 }]; for (const [accountId, amount] of grouped.entries()) if (amount > 0) journalLines.push({ accountId, debit: 0, credit: money(amount) }); if (number(inv.taxTotal) > 0) { const tax = (await tx.select({ id: financeAccounts.id }).from(financeAccounts).where(and(eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.code, "2100"))).limit(1))[0]; if (!tax) throw new FinanceError("Tax Payable system account is missing. Run Finance setup.", 409, "TAX_ACCOUNT_MISSING"); journalLines.push({ accountId: tax.id, debit: 0, credit: number(inv.taxTotal) }); } const journal = await createJournalTx(tx, context, { branchId: inv.branchId, periodId: period.id, entryDate: inv.issueDate, description: `Invoice ${inv.invoiceNumber}`, sourceType: "invoice", sourceId: inv.id, lines: journalLines }); await tx.update(financeJournals).set({ status: "posted", postedBy: context.userId, postedAt: new Date() }).where(eq(financeJournals.id, journal.id)); const [updated] = await tx.update(financeInvoices).set({ status: "issued", journalId: journal.id, updatedAt: new Date() }).where(eq(financeInvoices.id, invoiceId)).returning(); await audit(tx, context, "finance.invoice.issued", "finance_invoice", invoiceId, updated, inv.branchId); return updated; }); }
export async function listInvoices(orgId: string, branchId: string) { return db.select().from(financeInvoices).where(and(eq(financeInvoices.organizationId, orgId), eq(financeInvoices.branchId, branchId))).orderBy(desc(financeInvoices.issueDate)); }
export async function getInvoice(orgId: string, branchId: string, invoiceId: string) { const [invoice] = await db.select().from(financeInvoices).where(and(eq(financeInvoices.organizationId, orgId), eq(financeInvoices.branchId, branchId), eq(financeInvoices.id, invoiceId))).limit(1); if (!invoice) throw new FinanceError("Invoice not found.", 404, "INVOICE_NOT_FOUND"); const [lines, payments] = await Promise.all([db.select().from(financeInvoiceLines).where(and(eq(financeInvoiceLines.organizationId, orgId), eq(financeInvoiceLines.invoiceId, invoiceId))), db.select().from(financeInvoicePayments).where(and(eq(financeInvoicePayments.organizationId, orgId), eq(financeInvoicePayments.invoiceId, invoiceId))).orderBy(desc(financeInvoicePayments.paymentDate))]); return { invoice, lines, payments }; }
export async function recordInvoicePayment(context: FinanceContext, invoiceId: string, branchId: string, input: any) { return db.transaction(async tx => { const [inv] = await tx.select().from(financeInvoices).where(and(eq(financeInvoices.id, invoiceId), eq(financeInvoices.organizationId, context.organizationId), eq(financeInvoices.branchId, branchId))).limit(1); if (!inv || !["issued", "partially_paid"].includes(inv.status)) throw new FinanceError("An issued, unpaid invoice is required.", 404, "INVOICE_NOT_PAYABLE"); const remaining = money(number(inv.total) - number(inv.amountPaid)); if (input.amount > remaining) throw new FinanceError("Payment exceeds the outstanding invoice balance.", 400, "PAYMENT_EXCEEDS_BALANCE"); const [account] = await tx.select().from(financeAccounts).where(and(eq(financeAccounts.id, input.accountId), eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.isActive, true), eq(financeAccounts.accountType, "asset"))).limit(1); if (!account) throw new FinanceError("Select an active asset account for receiving this payment.", 400, "INVALID_PAYMENT_ACCOUNT"); const [period] = await tx.select().from(financePeriods).where(and(eq(financePeriods.organizationId, context.organizationId), eq(financePeriods.status, "open"), lte(financePeriods.startDate, input.paymentDate), gte(financePeriods.endDate, input.paymentDate))).limit(1); if (!period) throw new FinanceError("No open financial period contains the payment date.", 400, "NO_OPEN_PERIOD"); const ar = (await tx.select({ id: financeAccounts.id }).from(financeAccounts).where(and(eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.code, "1100"))).limit(1))[0]; if (!ar) throw new FinanceError("Accounts Receivable system account is missing. Run Finance setup.", 409, "AR_ACCOUNT_MISSING"); const journal = await createJournalTx(tx, context, { branchId: inv.branchId, periodId: period.id, entryDate: input.paymentDate, description: `Invoice payment ${inv.invoiceNumber}`, sourceType: "invoice_payment", lines: [{ accountId: input.accountId, debit: input.amount, credit: 0 }, { accountId: ar.id, debit: 0, credit: input.amount }] }); await tx.update(financeJournals).set({ status: "posted", postedBy: context.userId, postedAt: new Date() }).where(eq(financeJournals.id, journal.id)); const [payment] = await tx.insert(financeInvoicePayments).values({ organizationId: context.organizationId, invoiceId, branchId: inv.branchId, accountId: input.accountId, paymentDate: input.paymentDate, amount: input.amount.toFixed(2), method: input.method, reference: input.reference ?? null, journalId: journal.id, createdBy: context.userId }).returning(); const paid = money(number(inv.amountPaid) + input.amount); await tx.update(financeInvoices).set({ amountPaid: paid.toFixed(2), status: paid >= number(inv.total) ? "paid" : "partially_paid", updatedAt: new Date() }).where(eq(financeInvoices.id, invoiceId)); await audit(tx, context, "finance.invoice.payment_recorded", "finance_invoice_payment", payment.id, payment, inv.branchId); return payment; }); }


export async function createBill(context: FinanceContext, input: any) { return db.transaction(async tx => { await validateBranch(tx, context.organizationId, input.branchId); const [expenseAccount] = await tx.select().from(financeAccounts).where(and(eq(financeAccounts.id, input.expenseAccountId), eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.accountType, "expense"), eq(financeAccounts.isActive, true))).limit(1); if (!expenseAccount) throw new FinanceError("Select an active expense account belonging to this organization.", 400, "INVALID_BILL_ACCOUNT"); const [row] = await tx.insert(financeBills).values({ organizationId: context.organizationId, branchId: input.branchId, billNumber: input.billNumber, supplierName: input.supplierName, supplierReference: input.supplierReference ?? null, billDate: input.billDate, dueDate: input.dueDate, description: input.description, expenseAccountId: input.expenseAccountId, amount: input.amount.toFixed(2), createdBy: context.userId }).returning(); await audit(tx, context, "finance.bill.created", "finance_bill", row.id, row, input.branchId); return row; }); }
export async function listBills(orgId: string, branchId: string) { return db.select().from(financeBills).where(and(eq(financeBills.organizationId, orgId), eq(financeBills.branchId, branchId))).orderBy(desc(financeBills.billDate)); }
export async function issueBill(context: FinanceContext, billId: string, branchId: string) { return db.transaction(async tx => { const [bill] = await tx.select().from(financeBills).where(and(eq(financeBills.id, billId), eq(financeBills.organizationId, context.organizationId), eq(financeBills.branchId, branchId))).limit(1); if (!bill) throw new FinanceError("Supplier bill not found.", 404, "BILL_NOT_FOUND"); if (bill.status !== "draft") throw new FinanceError("Only draft supplier bills can be issued.", 409, "BILL_NOT_DRAFT"); const [period] = await tx.select().from(financePeriods).where(and(eq(financePeriods.organizationId, context.organizationId), eq(financePeriods.status, "open"), lte(financePeriods.startDate, bill.billDate), gte(financePeriods.endDate, bill.billDate))).limit(1); if (!period) throw new FinanceError("No open financial period contains the bill date.", 400, "NO_OPEN_PERIOD"); const [ap] = await tx.select({ id: financeAccounts.id }).from(financeAccounts).where(and(eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.code, "2000"))).limit(1); if (!ap) throw new FinanceError("Accounts Payable system account is missing. Run Finance setup.", 409, "AP_ACCOUNT_MISSING"); const journal = await createJournalTx(tx, context, { branchId: bill.branchId, periodId: period.id, entryDate: bill.billDate, description: `Supplier bill ${bill.billNumber}`, sourceType: "supplier_bill", sourceId: bill.id, lines: [{ accountId: bill.expenseAccountId, debit: number(bill.amount), credit: 0 }, { accountId: ap.id, debit: 0, credit: number(bill.amount) }] }); await tx.update(financeJournals).set({ status: "posted", postedBy: context.userId, postedAt: new Date() }).where(eq(financeJournals.id, journal.id)); const [updated] = await tx.update(financeBills).set({ status: "issued", journalId: journal.id, updatedAt: new Date() }).where(eq(financeBills.id, billId)).returning(); await audit(tx, context, "finance.bill.issued", "finance_bill", billId, updated, bill.branchId); return updated; }); }
export async function recordBillPayment(context: FinanceContext, billId: string, branchId: string, input: any) { return db.transaction(async tx => { const [bill] = await tx.select().from(financeBills).where(and(eq(financeBills.id, billId), eq(financeBills.organizationId, context.organizationId), eq(financeBills.branchId, branchId))).limit(1); if (!bill || !["issued", "partially_paid"].includes(bill.status)) throw new FinanceError("An issued, unpaid supplier bill is required.", 404, "BILL_NOT_PAYABLE"); const remaining = money(number(bill.amount) - number(bill.amountPaid)); if (input.amount > remaining) throw new FinanceError("Payment exceeds the outstanding supplier bill balance.", 400, "PAYMENT_EXCEEDS_BALANCE"); const [account] = await tx.select().from(financeAccounts).where(and(eq(financeAccounts.id, input.accountId), eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.isActive, true), eq(financeAccounts.accountType, "asset"))).limit(1); if (!account) throw new FinanceError("Select an active asset account for paying this bill.", 400, "INVALID_PAYMENT_ACCOUNT"); const [period] = await tx.select().from(financePeriods).where(and(eq(financePeriods.organizationId, context.organizationId), eq(financePeriods.status, "open"), lte(financePeriods.startDate, input.paymentDate), gte(financePeriods.endDate, input.paymentDate))).limit(1); if (!period) throw new FinanceError("No open financial period contains the payment date.", 400, "NO_OPEN_PERIOD"); const [ap] = await tx.select({ id: financeAccounts.id }).from(financeAccounts).where(and(eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.code, "2000"))).limit(1); if (!ap) throw new FinanceError("Accounts Payable system account is missing. Run Finance setup.", 409, "AP_ACCOUNT_MISSING"); const journal = await createJournalTx(tx, context, { branchId: bill.branchId, periodId: period.id, entryDate: input.paymentDate, description: `Supplier bill payment ${bill.billNumber}`, sourceType: "supplier_bill_payment", lines: [{ accountId: ap.id, debit: input.amount, credit: 0 }, { accountId: input.accountId, debit: 0, credit: input.amount }] }); await tx.update(financeJournals).set({ status: "posted", postedBy: context.userId, postedAt: new Date() }).where(eq(financeJournals.id, journal.id)); const [payment] = await tx.insert(financeBillPayments).values({ organizationId: context.organizationId, billId, branchId: bill.branchId, accountId: input.accountId, paymentDate: input.paymentDate, amount: input.amount.toFixed(2), method: input.method, reference: input.reference ?? null, journalId: journal.id, createdBy: context.userId }).returning(); const paid = money(number(bill.amountPaid) + input.amount); await tx.update(financeBills).set({ amountPaid: paid.toFixed(2), status: paid >= number(bill.amount) ? "paid" : "partially_paid", updatedAt: new Date() }).where(eq(financeBills.id, billId)); await audit(tx, context, "finance.bill.payment_recorded", "finance_bill_payment", payment.id, payment, bill.branchId); return payment; }); }

export async function createBankAccount(context: FinanceContext, input: any) { return db.transaction(async tx => { await validateBranch(tx, context.organizationId, input.branchId); const [organization] = await tx.select({ defaultCurrency: organizations.defaultCurrency }).from(organizations).where(eq(organizations.id, context.organizationId)).limit(1); if (organization && input.currency !== organization.defaultCurrency) throw new FinanceError("Bank account currency must match the organization default currency until multi-currency accounting is implemented.", 400, "CURRENCY_MISMATCH"); const [gl] = await tx.select().from(financeAccounts).where(and(eq(financeAccounts.id, input.accountId), eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.accountType, "asset"), eq(financeAccounts.isActive, true))).limit(1); if (!gl) throw new FinanceError("Bank account must be linked to an active asset account.", 400, "INVALID_BANK_GL_ACCOUNT"); let openingJournal: any = null; if (number(input.openingBalance) > 0) { const today = new Date().toISOString().slice(0, 10); const [period] = await tx.select().from(financePeriods).where(and(eq(financePeriods.organizationId, context.organizationId), eq(financePeriods.status, "open"), lte(financePeriods.startDate, today), gte(financePeriods.endDate, today))).limit(1); const [equity] = await tx.select({ id: financeAccounts.id }).from(financeAccounts).where(and(eq(financeAccounts.organizationId, context.organizationId), eq(financeAccounts.code, "3000"))).limit(1); if (!period || !equity) throw new FinanceError("An open financial period and Owner Equity account are required to record an opening bank balance.", 409, "OPENING_BALANCE_SETUP_REQUIRED"); openingJournal = await createJournalTx(tx, context, { branchId: input.branchId, periodId: period.id, entryDate: today, description: `Opening balance: ${input.name}`, sourceType: "bank_opening_balance", lines: [{ accountId: input.accountId, debit: number(input.openingBalance), credit: 0 }, { accountId: equity.id, debit: 0, credit: number(input.openingBalance) }] }); await tx.update(financeJournals).set({ status: "posted", postedBy: context.userId, postedAt: new Date() }).where(eq(financeJournals.id, openingJournal.id)); } const [row] = await tx.insert(financeBankAccounts).values({ organizationId: context.organizationId, ...input }).returning(); await audit(tx, context, "finance.bank_account.created", "finance_bank_account", row.id, { bankAccount: row, openingJournalId: openingJournal?.id ?? null }, input.branchId); return row; }); }
export async function listBankAccounts(orgId: string, branchId: string) { return db.select().from(financeBankAccounts).where(and(eq(financeBankAccounts.organizationId, orgId), eq(financeBankAccounts.branchId, branchId), eq(financeBankAccounts.isActive, true))); }
export async function createBankTransaction(context: FinanceContext, bankAccountId: string, branchId: string, input: any) { return db.transaction(async tx => { const [bank] = await tx.select().from(financeBankAccounts).where(and(eq(financeBankAccounts.id, bankAccountId), eq(financeBankAccounts.organizationId, context.organizationId), eq(financeBankAccounts.branchId, branchId))).limit(1); if (!bank) throw new FinanceError("Bank account not found.", 404, "BANK_ACCOUNT_NOT_FOUND"); const [row] = await tx.insert(financeBankTransactions).values({ organizationId: context.organizationId, branchId: bank.branchId, bankAccountId, ...input, createdBy: context.userId }).returning(); await audit(tx, context, "finance.bank_transaction.imported", "finance_bank_transaction", row.id, row, bank.branchId); return row; }); }
export async function listBankTransactions(orgId: string, bankAccountId: string, branchId: string) { return db.select().from(financeBankTransactions).where(and(eq(financeBankTransactions.organizationId, orgId), eq(financeBankTransactions.bankAccountId, bankAccountId), eq(financeBankTransactions.branchId, branchId))).orderBy(desc(financeBankTransactions.transactionDate)); }
export async function reconcileBankTransaction(context: FinanceContext, bankAccountId: string, transactionId: string, journalId: string, branchId: string) { return db.transaction(async tx => { const [bank] = await tx.select().from(financeBankAccounts).where(and(eq(financeBankAccounts.id, bankAccountId), eq(financeBankAccounts.organizationId, context.organizationId), eq(financeBankAccounts.branchId, branchId))).limit(1); const [statement] = await tx.select().from(financeBankTransactions).where(and(eq(financeBankTransactions.id, transactionId), eq(financeBankTransactions.organizationId, context.organizationId), eq(financeBankTransactions.bankAccountId, bankAccountId))).limit(1); const [journal] = await tx.select().from(financeJournals).where(and(eq(financeJournals.id, journalId), eq(financeJournals.organizationId, context.organizationId), eq(financeJournals.branchId, branchId), eq(financeJournals.status, "posted"))).limit(1); if (!bank || !statement || !journal) throw new FinanceError("Bank transaction or posted journal was not found.", 404, "RECONCILIATION_RECORD_NOT_FOUND"); if (statement.reconciliationStatus === "reconciled") throw new FinanceError("This bank transaction is already reconciled.", 409, "ALREADY_RECONCILED"); const lines = await tx.select().from(financeJournalLines).where(and(eq(financeJournalLines.organizationId, context.organizationId), eq(financeJournalLines.journalId, journalId), eq(financeJournalLines.accountId, bank.accountId))); const expected = statement.direction === "inflow" ? number(journal.totalDebit) - number(journal.totalCredit) : number(journal.totalCredit) - number(journal.totalDebit); const lineAmount = lines.reduce((s: any, l: any) => s + number(statement.direction === "inflow" ? l.debit : l.credit), 0); if (!lines.length || Math.abs(lineAmount - number(statement.amount)) > 0.009) throw new FinanceError("The selected journal does not match the bank statement amount and linked GL account.", 400, "BANK_MATCH_MISMATCH"); const [row] = await tx.update(financeBankTransactions).set({ journalId, reconciliationStatus: "reconciled", reconciledAt: new Date() }).where(eq(financeBankTransactions.id, transactionId)).returning(); await audit(tx, context, "finance.bank_transaction.reconciled", "finance_bank_transaction", transactionId, { journalId }, bank.branchId); return row; }); }

export async function trialBalance(orgId: string, branchId: string, from?: string, to?: string) { const filters = [eq(financeJournals.organizationId, orgId), eq(financeJournals.branchId, branchId), eq(financeJournals.status, "posted")]; if (from) filters.push(gte(financeJournals.entryDate, from)); if (to) filters.push(lte(financeJournals.entryDate, to)); const rows = await db.select({ accountId: financeAccounts.id, code: financeAccounts.code, name: financeAccounts.name, accountType: financeAccounts.accountType, normalBalance: financeAccounts.normalBalance, debit: sql<string>`coalesce(sum(case when ${financeJournals.id} is not null then ${financeJournalLines.debit} else 0 end),0)::text`, credit: sql<string>`coalesce(sum(case when ${financeJournals.id} is not null then ${financeJournalLines.credit} else 0 end),0)::text` }).from(financeAccounts).leftJoin(financeJournalLines, eq(financeJournalLines.accountId, financeAccounts.id)).leftJoin(financeJournals, and(eq(financeJournals.id, financeJournalLines.journalId), ...filters)).where(eq(financeAccounts.organizationId, orgId)).groupBy(financeAccounts.id).orderBy(asc(financeAccounts.code)); return rows.map(r => ({ ...r, debit: number(r.debit), credit: number(r.credit), balance: money(r.normalBalance === "debit" ? number(r.debit) - number(r.credit) : number(r.credit) - number(r.debit)) })); }
export async function incomeStatement(orgId: string, branchId: string, from?: string, to?: string) { const rows = await trialBalance(orgId, branchId, from, to); const revenue = rows.filter(r => r.accountType === "revenue").map(r => ({ ...r, balance: money(r.credit - r.debit) })); const expenses = rows.filter(r => r.accountType === "expense").map(r => ({ ...r, balance: money(r.debit - r.credit) })); const totalRevenue = money(revenue.reduce((s, r) => s + r.balance, 0)), totalExpenses = money(expenses.reduce((s, r) => s + r.balance, 0)); return { revenue, expenses, totalRevenue, totalExpenses, netProfit: money(totalRevenue - totalExpenses) }; }
export async function balanceSheet(orgId: string, branchId: string, to?: string) { const rows = await trialBalance(orgId, branchId, undefined, to); const assets = rows.filter(r => r.accountType === "asset").map(r => ({ ...r, balance: money(r.debit - r.credit) })); const liabilities = rows.filter(r => r.accountType === "liability").map(r => ({ ...r, balance: money(r.credit - r.debit) })); const equity = rows.filter(r => r.accountType === "equity").map(r => ({ ...r, balance: money(r.credit - r.debit) })); const currentEarnings = money(rows.filter(r => r.accountType === "revenue").reduce((s, r) => s + r.credit - r.debit, 0) - rows.filter(r => r.accountType === "expense").reduce((s, r) => s + r.debit - r.credit, 0)); const totalAssets = money(assets.reduce((s, r) => s + r.balance, 0)), totalLiabilities = money(liabilities.reduce((s, r) => s + r.balance, 0)), totalEquity = money(equity.reduce((s, r) => s + r.balance, 0) + currentEarnings); return { assets, liabilities, equity, currentEarnings, totalAssets, totalLiabilities, totalEquity, liabilitiesAndEquity: money(totalLiabilities + totalEquity), balanced: Math.abs(totalAssets - totalLiabilities - totalEquity) < 0.01 }; }
export async function generalLedger(orgId: string, branchId: string, accountId: string, from?: string, to?: string) { const f = [eq(financeJournalLines.organizationId, orgId), eq(financeJournalLines.accountId, accountId), eq(financeJournals.branchId, branchId), eq(financeJournals.status, "posted")]; if (from) f.push(gte(financeJournals.entryDate, from)); if (to) f.push(lte(financeJournals.entryDate, to)); const [account] = await db.select().from(financeAccounts).where(and(eq(financeAccounts.id, accountId), eq(financeAccounts.organizationId, orgId))).limit(1); if (!account) throw new FinanceError("Account not found.", 404, "ACCOUNT_NOT_FOUND"); const lines = await db.select({ date: financeJournals.entryDate, journalNumber: financeJournals.journalNumber, journalId: financeJournals.id, journalDescription: financeJournals.description, lineDescription: financeJournalLines.description, debit: financeJournalLines.debit, credit: financeJournalLines.credit }).from(financeJournalLines).innerJoin(financeJournals, and(eq(financeJournals.id, financeJournalLines.journalId), eq(financeJournals.organizationId, financeJournalLines.organizationId))).where(and(...f)).orderBy(asc(financeJournals.entryDate), asc(financeJournals.createdAt)); let running = 0; return { account, lines: lines.map(l => { running = money(running + (account.normalBalance === "debit" ? number(l.debit) - number(l.credit) : number(l.credit) - number(l.debit))); return { ...l, runningBalance: running }; }) }; }
export async function cashFlowStatement(orgId: string, branchId: string, from?: string, to?: string) { const [cashAccountRows, bankRows] = await Promise.all([db.select({ id: financeAccounts.id, code: financeAccounts.code, name: financeAccounts.name }).from(financeAccounts).where(and(eq(financeAccounts.organizationId, orgId), eq(financeAccounts.code, "1000"), eq(financeAccounts.isActive, true))), db.select({ accountId: financeBankAccounts.accountId }).from(financeBankAccounts).where(and(eq(financeBankAccounts.organizationId, orgId), eq(financeBankAccounts.branchId, branchId), eq(financeBankAccounts.isActive, true)))]); const ids = [...new Set([...cashAccountRows.map(a => a.id), ...bankRows.map(a => a.accountId)])]; if (!ids.length) return { cashAccounts: [], inflows: 0, outflows: 0, netCashFlow: 0 }; const f = [eq(financeJournalLines.organizationId, orgId), eq(financeJournals.branchId, branchId), eq(financeJournals.status, "posted"), inArray(financeJournalLines.accountId, ids)]; if (from) f.push(gte(financeJournals.entryDate, from)); if (to) f.push(lte(financeJournals.entryDate, to)); const rows = await db.select({ debit: sql<string>`coalesce(sum(${financeJournalLines.debit}),0)::text`, credit: sql<string>`coalesce(sum(${financeJournalLines.credit}),0)::text` }).from(financeJournalLines).innerJoin(financeJournals, and(eq(financeJournals.id, financeJournalLines.journalId), eq(financeJournals.organizationId, financeJournalLines.organizationId))).where(and(...f)); const inflows = number(rows[0]?.debit), outflows = number(rows[0]?.credit); return { cashAccounts: [...cashAccountRows, ...bankRows], inflows: money(inflows), outflows: money(outflows), netCashFlow: money(inflows - outflows) }; }
export async function financeDashboard(orgId: string, branchId: string) { const [tb, invoiceRows, billRows, expenseRows, bankRows] = await Promise.all([trialBalance(orgId, branchId), db.select({ total: sql<string>`coalesce(sum(${financeInvoices.total} - ${financeInvoices.amountPaid}),0)::text` }).from(financeInvoices).where(and(eq(financeInvoices.organizationId, orgId), eq(financeInvoices.branchId, branchId), sql`${financeInvoices.status} in ('issued','partially_paid')`)), db.select({ total: sql<string>`coalesce(sum(${financeBills.amount} - ${financeBills.amountPaid}),0)::text` }).from(financeBills).where(and(eq(financeBills.organizationId, orgId), eq(financeBills.branchId, branchId), sql`${financeBills.status} in ('issued','partially_paid')`)), db.select({ total: sql<string>`coalesce(sum(${financeExpenses.amount}),0)::text` }).from(financeExpenses).where(and(eq(financeExpenses.organizationId, orgId), eq(financeExpenses.branchId, branchId))), db.select({ id: financeBankAccounts.id, name: financeBankAccounts.name, currency: financeBankAccounts.currency, openingBalance: financeBankAccounts.openingBalance }).from(financeBankAccounts).where(and(eq(financeBankAccounts.organizationId, orgId), eq(financeBankAccounts.branchId, branchId), eq(financeBankAccounts.isActive, true)))]); return { trialBalanceTotals: { debit: money(tb.reduce((s, r) => s + r.debit, 0)), credit: money(tb.reduce((s, r) => s + r.credit, 0)) }, outstandingReceivables: number(invoiceRows[0]?.total), outstandingPayables: number(billRows[0]?.total), recordedExpenses: number(expenseRows[0]?.total), bankAccounts: bankRows }; }

async function requireSourceModule(tx: any, organizationId: string, key: string) {
  const [module] = await tx.select({ id: modules.id }).from(modules).where(eq(modules.key, key)).limit(1);
  if (!module) throw new FinanceError(`${key.toUpperCase()} module is not registered.`, 409, "SOURCE_MODULE_NOT_REGISTERED");
  const [enabled] = await tx.select({ id: organizationModules.id }).from(organizationModules)
    .where(and(eq(organizationModules.organizationId, organizationId), eq(organizationModules.moduleId, module.id), eq(organizationModules.status, "enabled"))).limit(1);
  if (!enabled) throw new FinanceError(`${key.toUpperCase()} module is not enabled for this organization.`, 409, "SOURCE_MODULE_DISABLED");
}
async function accountByCode(tx: any, organizationId: string, code: string) {
  const [account] = await tx.select().from(financeAccounts).where(and(
    eq(financeAccounts.organizationId, organizationId), eq(financeAccounts.code, code), eq(financeAccounts.isActive, true)
  )).limit(1);
  if (!account) throw new FinanceError(`Required finance account ${code} is missing or inactive. Run Finance setup or activate the account.`, 409, "INTEGRATION_ACCOUNT_MISSING");
  return account;
}
async function periodForDate(tx: any, organizationId: string, date: string) {
  const [period] = await tx.select().from(financePeriods).where(and(
    eq(financePeriods.organizationId, organizationId), eq(financePeriods.status, "open"),
    lte(financePeriods.startDate, date), gte(financePeriods.endDate, date)
  )).limit(1);
  if (!period) throw new FinanceError(`No open financial period contains ${date}.`, 409, "NO_OPEN_PERIOD");
  return period;
}
async function postIntegrationJournal(tx: any, context: FinanceContext, input: { branchId: string; date: string; description: string; sourceType: string; sourceId: string; lines: FinanceLineInput[] }) {
  const [existing] = await tx.select().from(financeJournals).where(and(
    eq(financeJournals.organizationId, context.organizationId), eq(financeJournals.sourceType, input.sourceType),
    eq(financeJournals.sourceId, input.sourceId)
  )).limit(1);
  if (existing) return { journal: existing, created: false };
  const period = await periodForDate(tx, context.organizationId, input.date);
  const journal = await createJournalTx(tx, context, {
    branchId: input.branchId, periodId: period.id, entryDate: input.date,
    description: input.description, sourceType: input.sourceType, sourceId: input.sourceId, lines: input.lines
  });
  const [posted] = await tx.update(financeJournals).set({ status: "posted", postedBy: context.userId, postedAt: new Date(), updatedAt: new Date() })
    .where(eq(financeJournals.id, journal.id)).returning();
  await audit(tx, context, "finance.integration.posted", "finance_journal", posted.id,
    { sourceType: input.sourceType, sourceId: input.sourceId, journalNumber: posted.journalNumber }, input.branchId);
  return { journal: posted, created: true };
}

export async function postPosSaleToLedger(context: FinanceContext, branchId: string, saleId: string) {
  return db.transaction(async tx => {
    await requireSourceModule(tx, context.organizationId, "pos");
    const [sale] = await tx.select().from(posSales).where(and(
      eq(posSales.id, saleId), eq(posSales.organizationId, context.organizationId), eq(posSales.branchId, branchId)
    )).for("update").limit(1);
    if (!sale) throw new FinanceError("POS sale not found in this branch.", 404, "POS_SALE_NOT_FOUND");
    if (sale.status === "voided") throw new FinanceError("Voided sales are not posted to the ledger.", 409, "POS_SALE_NOT_POSTABLE");
    const [existing] = await tx.select().from(financeJournals).where(and(
      eq(financeJournals.organizationId, context.organizationId), eq(financeJournals.sourceType, "pos_sale"), eq(financeJournals.sourceId, sale.id)
    )).limit(1);
    if (existing) return { journal: existing, created: false };
    const payments = await tx.select().from(posSalePayments).where(and(
      eq(posSalePayments.organizationId, context.organizationId), eq(posSalePayments.saleId, sale.id), eq(posSalePayments.status, "captured")
    ));
    if (!payments.length) throw new FinanceError("The sale has no captured payments.", 409, "POS_PAYMENTS_MISSING");
    const totalPaid = money(payments.reduce((sum: any, p: any) => sum + number(p.amount), 0));
    if (Math.abs(totalPaid - number(sale.total)) > 0.009) throw new FinanceError("Captured POS payments do not equal the sale total.", 409, "POS_PAYMENT_TOTAL_MISMATCH");
    const cash = money(payments.filter((p: any) => p.method === "cash").reduce((sum: number, p: any) => sum + number(p.amount), 0));
    const nonCash = money(totalPaid - cash);
    const cashAccount = await accountByCode(tx, context.organizationId, "1000");
    const bankAccount = await accountByCode(tx, context.organizationId, "1010");
    const revenueAccount = await accountByCode(tx, context.organizationId, "4000");
    const lines: FinanceLineInput[] = [];
    if (cash > 0) lines.push({ accountId: cashAccount.id, debit: cash, credit: 0, description: "Cash received" });
    if (nonCash > 0) lines.push({ accountId: bankAccount.id, debit: nonCash, credit: 0, description: "Electronic/card settlement clearing" });
    const tax = number(sale.taxTotal);
    const revenue = money(number(sale.total) - tax);
    if (revenue > 0) lines.push({ accountId: revenueAccount.id, debit: 0, credit: revenue, description: "POS sales revenue" });
    if (tax > 0) { const taxAccount = await accountByCode(tx, context.organizationId, "2100"); lines.push({ accountId: taxAccount.id, debit: 0, credit: tax, description: "Sales tax payable" }); }
    const saleLines = await tx.select({
      quantity: posSaleLines.quantity, unitCost: posSaleLines.unitCost, trackInventory: inventoryProducts.trackInventory
    }).from(posSaleLines).innerJoin(inventoryProducts, and(
      eq(inventoryProducts.organizationId, posSaleLines.organizationId), eq(inventoryProducts.id, posSaleLines.productId)
    )).where(and(eq(posSaleLines.organizationId, context.organizationId), eq(posSaleLines.saleId, sale.id)));
    const cogs = money(saleLines.filter((l: any) => l.trackInventory).reduce((sum: number, l: any) => sum + number(l.quantity) * number(l.unitCost), 0));
    if (cogs > 0) {
      const inventory = await accountByCode(tx, context.organizationId, "1200");
      const cost = await accountByCode(tx, context.organizationId, "5000");
      lines.push({ accountId: cost.id, debit: cogs, credit: 0, description: "Cost of goods sold" });
      lines.push({ accountId: inventory.id, debit: 0, credit: cogs, description: "Inventory relieved" });
    }
    return postIntegrationJournal(tx, context, {
      branchId, date: sale.completedAt.toISOString().slice(0, 10),
      description: `POS sale ${sale.saleNumber}`, sourceType: "pos_sale", sourceId: sale.id, lines
    });
  });
}

export async function postPosReturnToLedger(context: FinanceContext, branchId: string, returnId: string) {
  return db.transaction(async tx => {
    await requireSourceModule(tx, context.organizationId, "pos");
    const [record] = await tx.select().from(posReturns).where(and(
      eq(posReturns.id, returnId), eq(posReturns.organizationId, context.organizationId), eq(posReturns.branchId, branchId)
    )).for("update").limit(1);
    if (!record) throw new FinanceError("POS return not found in this branch.", 404, "POS_RETURN_NOT_FOUND");
    if (record.status !== "completed") throw new FinanceError("Only completed POS returns can be posted.", 409, "POS_RETURN_NOT_POSTABLE");
    const [saleJournal] = await tx.select({ id: financeJournals.id }).from(financeJournals).where(and(
      eq(financeJournals.organizationId, context.organizationId), eq(financeJournals.sourceType, "pos_sale"), eq(financeJournals.sourceId, record.saleId), eq(financeJournals.status, "posted")
    )).limit(1);
    if (!saleJournal) throw new FinanceError("Post the original POS sale to Finance before posting its return.", 409, "ORIGINAL_SALE_NOT_POSTED");
    const [existing] = await tx.select().from(financeJournals).where(and(
      eq(financeJournals.organizationId, context.organizationId), eq(financeJournals.sourceType, "pos_return"), eq(financeJournals.sourceId, record.id)
    )).limit(1);
    if (existing) return { journal: existing, created: false };
    const refund = number(record.refundTotal);
    if (refund <= 0) throw new FinanceError("The return has no refund amount.", 409, "POS_REFUND_MISSING");
    const refundAccount = record.refundMethod === "cash"
      ? await accountByCode(tx, context.organizationId, "1000")
      : await accountByCode(tx, context.organizationId, "1010");
    const revenue = await accountByCode(tx, context.organizationId, "4000");
    const lines: FinanceLineInput[] = [
      { accountId: revenue.id, debit: refund, credit: 0, description: "POS sales return" },
      { accountId: refundAccount.id, debit: 0, credit: refund, description: "Customer refund" }
    ];
    const returnLines = await tx.select({
      quantity: posReturnLines.quantity, restocked: posReturnLines.restocked, unitCost: posSaleLines.unitCost,
      trackInventory: inventoryProducts.trackInventory
    }).from(posReturnLines).innerJoin(posSaleLines, and(
      eq(posSaleLines.organizationId, posReturnLines.organizationId), eq(posSaleLines.id, posReturnLines.saleLineId)
    )).innerJoin(inventoryProducts, and(
      eq(inventoryProducts.organizationId, posSaleLines.organizationId), eq(inventoryProducts.id, posSaleLines.productId)
    )).where(and(eq(posReturnLines.organizationId, context.organizationId), eq(posReturnLines.returnId, record.id)));
    const restockedCost = money(returnLines.filter((l: any) => l.restocked && l.trackInventory).reduce((sum: number, l: any) => sum + number(l.quantity) * number(l.unitCost), 0));
    if (restockedCost > 0) {
      const inventory = await accountByCode(tx, context.organizationId, "1200");
      const cost = await accountByCode(tx, context.organizationId, "5000");
      lines.push({ accountId: inventory.id, debit: restockedCost, credit: 0, description: "Returned goods restored to inventory" });
      lines.push({ accountId: cost.id, debit: 0, credit: restockedCost, description: "Reverse cost of returned goods" });
    }
    return postIntegrationJournal(tx, context, {
      branchId, date: (record.decidedAt ?? record.createdAt).toISOString().slice(0, 10),
      description: `POS return ${record.returnNumber}`, sourceType: "pos_return", sourceId: record.id, lines
    });
  });
}

export async function postPayrollToLedger(context: FinanceContext, branchId: string, runId: string, paymentAccountId: string) {
  return db.transaction(async tx => {
    await requireSourceModule(tx, context.organizationId, "hr");
    const [run] = await tx.select().from(hrPayrollRuns).where(and(
      eq(hrPayrollRuns.id, runId), eq(hrPayrollRuns.organizationId, context.organizationId), eq(hrPayrollRuns.branchId, branchId)
    )).for("update").limit(1);
    if (!run) throw new FinanceError("Payroll run not found in this branch.", 404, "PAYROLL_NOT_FOUND");
    if (run.status !== "paid" || !run.paidAt) throw new FinanceError("Only paid payroll runs can be posted to Finance.", 409, "PAYROLL_NOT_PAID");
    const [existing] = await tx.select().from(financeJournals).where(and(
      eq(financeJournals.organizationId, context.organizationId), eq(financeJournals.sourceType, "hr_payroll"), eq(financeJournals.sourceId, run.id)
    )).limit(1);
    if (existing) return { journal: existing, created: false };
    const [paymentAccount] = await tx.select().from(financeAccounts).where(and(
      eq(financeAccounts.id, paymentAccountId), eq(financeAccounts.organizationId, context.organizationId),
      eq(financeAccounts.accountType, "asset"), eq(financeAccounts.isActive, true)
    )).limit(1);
    if (!paymentAccount) throw new FinanceError("Select an active asset account for the payroll payment.", 400, "INVALID_PAYMENT_ACCOUNT");
    const salary = await accountByCode(tx, context.organizationId, "6300");
    const deductionsLiability = await accountByCode(tx, context.organizationId, "2200");
    const gross = number(run.grossTotal), net = number(run.netTotal), deductions = money(gross - net);
    if (gross <= 0 || net <= 0 || deductions < 0 || Math.abs(deductions - number(run.deductionTotal)) > 0.009) throw new FinanceError("Payroll totals are invalid or do not reconcile.", 409, "INVALID_PAYROLL_TOTAL");
    const [organization] = await tx.select({ defaultCurrency: organizations.defaultCurrency }).from(organizations).where(eq(organizations.id, context.organizationId)).limit(1);
    if (organization && organization.defaultCurrency !== run.currency) throw new FinanceError("Payroll currency must match the organization accounting currency.", 409, "PAYROLL_CURRENCY_MISMATCH");
    const lines: FinanceLineInput[] = [
      { accountId: salary.id, debit: gross, credit: 0, description: "Gross payroll expense" },
      { accountId: paymentAccount.id, debit: 0, credit: net, description: "Net payroll paid" }
    ];
    if (deductions > 0) lines.push({ accountId: deductionsLiability.id, debit: 0, credit: deductions, description: "Payroll deductions payable" });
    return postIntegrationJournal(tx, context, {
      branchId, date: run.paidAt.toISOString().slice(0, 10),
      description: `Payroll ${run.runNumber}`, sourceType: "hr_payroll", sourceId: run.id, lines
    });
  });
}

export async function postPosVoidToLedger(context: FinanceContext, branchId: string, saleId: string) {
  return db.transaction(async tx => {
    await requireSourceModule(tx, context.organizationId, "pos");
    const [sale] = await tx.select().from(posSales).where(and(
      eq(posSales.id, saleId), eq(posSales.organizationId, context.organizationId), eq(posSales.branchId, branchId)
    )).for("update").limit(1);
    if (!sale || sale.status !== "voided") throw new FinanceError("A voided POS sale was not found in this branch.", 404, "VOIDED_SALE_NOT_FOUND");
    const [existing] = await tx.select().from(financeJournals).where(and(
      eq(financeJournals.organizationId, context.organizationId), eq(financeJournals.sourceType, "pos_void"), eq(financeJournals.sourceId, sale.id)
    )).limit(1);
    if (existing) return { journal: existing, created: false };
    const [original] = await tx.select().from(financeJournals).where(and(
      eq(financeJournals.organizationId, context.organizationId), eq(financeJournals.sourceType, "pos_sale"),
      eq(financeJournals.sourceId, sale.id), eq(financeJournals.status, "posted")
    )).limit(1);
    if (!original) return { journal: null, created: false, reason: "The original sale was never posted to Finance; no reversal is required." };
    const originalLines = await tx.select().from(financeJournalLines).where(and(
      eq(financeJournalLines.organizationId, context.organizationId), eq(financeJournalLines.journalId, original.id)
    ));
    const lines: FinanceLineInput[] = originalLines.map((line: any) => ({
      accountId: line.accountId, debit: number(line.credit), credit: number(line.debit),
      description: `Reversal: ${line.description ?? "original POS sale"}`
    })).filter((line: any) => line.debit > 0 || line.credit > 0);
    return postIntegrationJournal(tx, context, {
      branchId, date: (sale.voidedAt ?? new Date()).toISOString().slice(0, 10),
      description: `Void reversal ${sale.saleNumber}`, sourceType: "pos_void", sourceId: sale.id, lines
    });
  });
}

/** Cross-module operational summary. Each source module contributes only when enabled. */
export async function consolidatedBusinessReport(organizationId: string, branchId: string, from?: string, to?: string) {
  const { procurementPurchaseOrders, hrPayrollRuns, crmOpportunities, inventoryStockBalances, inventoryProducts } = await import("../../db/schema/index.js");
  const [organization] = await db.select({ defaultCurrency: organizations.defaultCurrency }).from(organizations).where(eq(organizations.id, organizationId)).limit(1);
  const enabledRows = await db.select({ key: modules.key }).from(organizationModules)
    .innerJoin(modules, eq(modules.id, organizationModules.moduleId))
    .where(and(eq(organizationModules.organizationId, organizationId), eq(organizationModules.status, "enabled")));
  const enabled = new Set(enabledRows.map(row => row.key));
  const inRange = (column: any, timestampColumn = false) => and(
    from ? gte(column, timestampColumn ? new Date(`${from}T00:00:00.000Z`) : from) : undefined,
    to ? lte(column, timestampColumn ? new Date(`${to}T23:59:59.999Z`) : to) : undefined,
  );
  const sumValue = (rows: any[]) => Number(rows[0]?.total ?? 0);
  const countValue = (rows: any[]) => Number(rows[0]?.count ?? 0);
  const result: any = {
    period: { from: from ?? null, to: to ?? null },
    currency: organization?.defaultCurrency ?? null,
    modules: { pos: enabled.has("pos"), finance: enabled.has("finance"), procurement: enabled.has("procurement"), hr: enabled.has("hr"), crm: enabled.has("crm"), inventory: enabled.has("inventory") },
    pos: null, finance: null, procurement: null, hr: null, crm: null, inventory: null,
  };
  if (enabled.has("pos")) {
    const [sales, returns, saleCount] = await Promise.all([
      db.select({ total: sql<string>`coalesce(sum(${posSales.total}), 0)` }).from(posSales).where(and(eq(posSales.organizationId, organizationId), eq(posSales.branchId, branchId), sql`${posSales.status} <> 'voided'`, inRange(posSales.completedAt, true))),
      db.select({ total: sql<string>`coalesce(sum(${posSales.returnedTotal}), 0)` }).from(posSales).where(and(eq(posSales.organizationId, organizationId), eq(posSales.branchId, branchId), sql`${posSales.status} <> 'voided'`, inRange(posSales.completedAt, true))),
      db.select({ count: sql<number>`count(*)::int` }).from(posSales).where(and(eq(posSales.organizationId, organizationId), eq(posSales.branchId, branchId), sql`${posSales.status} <> 'voided'`, inRange(posSales.completedAt, true))),
    ]);
    const gross = sumValue(sales), refunded = sumValue(returns);
    result.pos = { grossSales: gross, returns: refunded, netSales: Number((gross - refunded).toFixed(2)), transactionCount: countValue(saleCount) };
  }
  if (enabled.has("finance")) {
    const [invoices, bills, expenses] = await Promise.all([
      db.select({ total: sql<string>`coalesce(sum(${financeInvoices.total}), 0)` }).from(financeInvoices).where(and(eq(financeInvoices.organizationId, organizationId), eq(financeInvoices.branchId, branchId), inArray(financeInvoices.status, ["issued", "partially_paid", "paid"]), inRange(financeInvoices.issueDate))),
      db.select({ total: sql<string>`coalesce(sum(${financeBills.amount}), 0)` }).from(financeBills).where(and(eq(financeBills.organizationId, organizationId), eq(financeBills.branchId, branchId), inArray(financeBills.status, ["issued", "partially_paid", "paid"]), inRange(financeBills.billDate))),
      db.select({ total: sql<string>`coalesce(sum(${financeExpenses.amount}), 0)` }).from(financeExpenses).where(and(eq(financeExpenses.organizationId, organizationId), eq(financeExpenses.branchId, branchId), inRange(financeExpenses.expenseDate))),
    ]);
    result.finance = { invoicesIssued: sumValue(invoices), supplierBills: sumValue(bills), recordedExpenses: sumValue(expenses) };
  }
  if (enabled.has("procurement")) {
    const [orders, orderCount] = await Promise.all([
      db.select({ currency: procurementPurchaseOrders.currency, total: sql<string>`coalesce(sum(${procurementPurchaseOrders.total}), 0)` }).from(procurementPurchaseOrders).where(and(eq(procurementPurchaseOrders.organizationId, organizationId), eq(procurementPurchaseOrders.branchId, branchId), inArray(procurementPurchaseOrders.status, ["issued", "partially_received", "received"]), inRange(procurementPurchaseOrders.orderDate))).groupBy(procurementPurchaseOrders.currency),
      db.select({ count: sql<number>`count(*)::int` }).from(procurementPurchaseOrders).where(and(eq(procurementPurchaseOrders.organizationId, organizationId), eq(procurementPurchaseOrders.branchId, branchId), inArray(procurementPurchaseOrders.status, ["issued", "partially_received", "received"]), inRange(procurementPurchaseOrders.orderDate))),
    ]);
    result.procurement = { purchaseOrderValueByCurrency: orders.map(row => ({ currency: row.currency, total: Number(row.total ?? 0) })), purchaseOrderCount: countValue(orderCount) };
  }
  if (enabled.has("hr")) {
    const [payroll, payrollCount] = await Promise.all([
      db.select({ total: sql<string>`coalesce(sum(${hrPayrollRuns.netTotal}), 0)` }).from(hrPayrollRuns).where(and(eq(hrPayrollRuns.organizationId, organizationId), eq(hrPayrollRuns.branchId, branchId), eq(hrPayrollRuns.status, "paid"), inRange(hrPayrollRuns.paymentDate))),
      db.select({ count: sql<number>`count(*)::int` }).from(hrPayrollRuns).where(and(eq(hrPayrollRuns.organizationId, organizationId), eq(hrPayrollRuns.branchId, branchId), eq(hrPayrollRuns.status, "paid"), inRange(hrPayrollRuns.paymentDate))),
    ]);
    result.hr = { paidNetPayroll: sumValue(payroll), paidPayrollRuns: countValue(payrollCount) };
  }
  if (enabled.has("crm")) {
    const opportunities = await db.select({ currency: crmOpportunities.currency, status: crmOpportunities.status, total: sql<string>`coalesce(sum(${crmOpportunities.amount}), 0)`, count: sql<number>`count(*)::int` })
      .from(crmOpportunities).where(and(eq(crmOpportunities.organizationId, organizationId), eq(crmOpportunities.branchId, branchId), inRange(crmOpportunities.createdAt, true)))
      .groupBy(crmOpportunities.currency, crmOpportunities.status);
    result.crm = { opportunityPipelineByCurrency: opportunities.map(row => ({ currency: row.currency, status: row.status, amount: Number(row.total ?? 0), count: Number(row.count ?? 0) })) };
  }
  if (enabled.has("inventory")) {
    const [valuation, trackedProducts] = await Promise.all([
      db.select({ total: sql<string>`coalesce(sum(${inventoryStockBalances.quantityOnHand} * ${inventoryProducts.costPrice}), 0)` })
        .from(inventoryStockBalances).innerJoin(inventoryProducts, and(eq(inventoryProducts.organizationId, inventoryStockBalances.organizationId), eq(inventoryProducts.id, inventoryStockBalances.productId)))
        .where(and(eq(inventoryStockBalances.organizationId, organizationId), eq(inventoryStockBalances.branchId, branchId), eq(inventoryProducts.trackInventory, true))),
      db.select({ count: sql<number>`count(*)::int` }).from(inventoryStockBalances)
        .innerJoin(inventoryProducts, and(eq(inventoryProducts.organizationId, inventoryStockBalances.organizationId), eq(inventoryProducts.id, inventoryStockBalances.productId)))
        .where(and(eq(inventoryStockBalances.organizationId, organizationId), eq(inventoryStockBalances.branchId, branchId), eq(inventoryProducts.trackInventory, true))),
    ]);
    result.inventory = { currentStockValuationAtCurrentProductCost: sumValue(valuation), trackedProductCount: countValue(trackedProducts), valuationBasis: "current quantity on hand multiplied by current product cost; this is a snapshot, not FIFO or weighted-average costing" };
  }
  return result;
}
