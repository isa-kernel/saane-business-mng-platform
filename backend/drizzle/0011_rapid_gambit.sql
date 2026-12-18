CREATE TABLE "finance_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"code" varchar(30) NOT NULL,
	"name" varchar(180) NOT NULL,
	"account_type" varchar(20) NOT NULL,
	"normal_balance" varchar(6) NOT NULL,
	"description" text,
	"is_system" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_accounts_type_check" CHECK ("finance_accounts"."account_type" in ('asset','liability','equity','revenue','expense')),
	CONSTRAINT "finance_accounts_normal_balance_check" CHECK ("finance_accounts"."normal_balance" in ('debit','credit'))
);
--> statement-breakpoint
CREATE TABLE "finance_bank_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"institution" varchar(150),
	"account_number_masked" varchar(80),
	"currency" varchar(3) NOT NULL,
	"opening_balance" numeric(16, 2) DEFAULT '0' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "finance_bank_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"bank_account_id" uuid NOT NULL,
	"transaction_date" date NOT NULL,
	"direction" varchar(8) NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	"reference" varchar(160),
	"description" varchar(500) NOT NULL,
	"journal_id" uuid,
	"reconciliation_status" varchar(15) DEFAULT 'unreconciled' NOT NULL,
	"reconciled_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_bank_transactions_direction_check" CHECK ("finance_bank_transactions"."direction" in ('inflow','outflow')),
	CONSTRAINT "finance_bank_transactions_status_check" CHECK ("finance_bank_transactions"."reconciliation_status" in ('unreconciled','reconciled')),
	CONSTRAINT "finance_bank_transactions_amount_check" CHECK ("finance_bank_transactions"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "finance_bill_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"bill_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"payment_date" date NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	"method" varchar(20) NOT NULL,
	"reference" varchar(160),
	"journal_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_bill_payments_amount_check" CHECK ("finance_bill_payments"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "finance_bills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"bill_number" varchar(50) NOT NULL,
	"supplier_name" varchar(180) NOT NULL,
	"supplier_reference" varchar(160),
	"bill_date" date NOT NULL,
	"due_date" date NOT NULL,
	"description" varchar(500) NOT NULL,
	"expense_account_id" uuid NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	"amount_paid" numeric(16, 2) DEFAULT '0' NOT NULL,
	"status" varchar(15) DEFAULT 'draft' NOT NULL,
	"journal_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_bills_status_check" CHECK ("finance_bills"."status" in ('draft','issued','partially_paid','paid','void')),
	CONSTRAINT "finance_bills_amount_check" CHECK ("finance_bills"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "finance_expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"expense_number" varchar(50) NOT NULL,
	"expense_date" date NOT NULL,
	"payee" varchar(180) NOT NULL,
	"description" varchar(500) NOT NULL,
	"expense_account_id" uuid NOT NULL,
	"payment_account_id" uuid NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	"payment_method" varchar(20) NOT NULL,
	"reference" varchar(160),
	"journal_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "finance_invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"description" varchar(300) NOT NULL,
	"quantity" numeric(14, 3) NOT NULL,
	"unit_price" numeric(16, 2) NOT NULL,
	"discount_amount" numeric(16, 2) DEFAULT '0' NOT NULL,
	"tax_amount" numeric(16, 2) DEFAULT '0' NOT NULL,
	"line_total" numeric(16, 2) NOT NULL,
	"revenue_account_id" uuid NOT NULL,
	CONSTRAINT "finance_invoice_lines_qty_check" CHECK ("finance_invoice_lines"."quantity" > 0),
	CONSTRAINT "finance_invoice_lines_total_check" CHECK ("finance_invoice_lines"."line_total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "finance_invoice_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"payment_date" date NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	"method" varchar(20) NOT NULL,
	"reference" varchar(160),
	"journal_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_invoice_payments_amount_check" CHECK ("finance_invoice_payments"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "finance_invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"invoice_number" varchar(50) NOT NULL,
	"customer_name" varchar(180) NOT NULL,
	"customer_email" varchar(255),
	"customer_phone" varchar(40),
	"issue_date" date NOT NULL,
	"due_date" date NOT NULL,
	"currency" varchar(3) NOT NULL,
	"subtotal" numeric(16, 2) NOT NULL,
	"discount_total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"tax_total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"total" numeric(16, 2) NOT NULL,
	"amount_paid" numeric(16, 2) DEFAULT '0' NOT NULL,
	"status" varchar(15) DEFAULT 'draft' NOT NULL,
	"notes" text,
	"journal_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_invoices_status_check" CHECK ("finance_invoices"."status" in ('draft','issued','partially_paid','paid','void'))
);
--> statement-breakpoint
CREATE TABLE "finance_journal_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"journal_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"description" varchar(300),
	"debit" numeric(16, 2) DEFAULT '0' NOT NULL,
	"credit" numeric(16, 2) DEFAULT '0' NOT NULL,
	CONSTRAINT "finance_journal_lines_nonnegative_check" CHECK ("finance_journal_lines"."debit" >= 0 and "finance_journal_lines"."credit" >= 0),
	CONSTRAINT "finance_journal_lines_one_side_check" CHECK (("finance_journal_lines"."debit" > 0 and "finance_journal_lines"."credit" = 0) or ("finance_journal_lines"."credit" > 0 and "finance_journal_lines"."debit" = 0))
);
--> statement-breakpoint
CREATE TABLE "finance_journals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"period_id" uuid NOT NULL,
	"journal_number" varchar(50) NOT NULL,
	"entry_date" date NOT NULL,
	"description" varchar(500) NOT NULL,
	"source_type" varchar(40) DEFAULT 'manual' NOT NULL,
	"source_id" uuid,
	"status" varchar(12) DEFAULT 'draft' NOT NULL,
	"total_debit" numeric(16, 2) DEFAULT '0' NOT NULL,
	"total_credit" numeric(16, 2) DEFAULT '0' NOT NULL,
	"created_by" uuid NOT NULL,
	"posted_by" uuid,
	"posted_at" timestamp with time zone,
	"reversal_of_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_journals_status_check" CHECK ("finance_journals"."status" in ('draft','posted','reversed'))
);
--> statement-breakpoint
CREATE TABLE "finance_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"status" varchar(12) DEFAULT 'open' NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_periods_dates_check" CHECK ("finance_periods"."end_date" >= "finance_periods"."start_date"),
	CONSTRAINT "finance_periods_status_check" CHECK ("finance_periods"."status" in ('open','closed'))
);
--> statement-breakpoint
ALTER TABLE "finance_accounts" ADD CONSTRAINT "finance_accounts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bank_accounts" ADD CONSTRAINT "finance_bank_accounts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bank_accounts" ADD CONSTRAINT "finance_bank_accounts_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bank_accounts" ADD CONSTRAINT "finance_bank_accounts_gl_account_fk" FOREIGN KEY ("organization_id","account_id") REFERENCES "public"."finance_accounts"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bank_transactions" ADD CONSTRAINT "finance_bank_transactions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bank_transactions" ADD CONSTRAINT "finance_bank_transactions_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bank_transactions" ADD CONSTRAINT "finance_bank_transactions_bank_fk" FOREIGN KEY ("organization_id","bank_account_id") REFERENCES "public"."finance_bank_accounts"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bill_payments" ADD CONSTRAINT "finance_bill_payments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bill_payments" ADD CONSTRAINT "finance_bill_payments_bill_fk" FOREIGN KEY ("organization_id","bill_id") REFERENCES "public"."finance_bills"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bill_payments" ADD CONSTRAINT "finance_bill_payments_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bill_payments" ADD CONSTRAINT "finance_bill_payments_account_fk" FOREIGN KEY ("organization_id","account_id") REFERENCES "public"."finance_accounts"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bills" ADD CONSTRAINT "finance_bills_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bills" ADD CONSTRAINT "finance_bills_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bills" ADD CONSTRAINT "finance_bills_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_bills" ADD CONSTRAINT "finance_bills_expense_account_fk" FOREIGN KEY ("organization_id","expense_account_id") REFERENCES "public"."finance_accounts"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_expenses" ADD CONSTRAINT "finance_expenses_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_expenses" ADD CONSTRAINT "finance_expenses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_expenses" ADD CONSTRAINT "finance_expenses_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_expenses" ADD CONSTRAINT "finance_expenses_expense_account_fk" FOREIGN KEY ("organization_id","expense_account_id") REFERENCES "public"."finance_accounts"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_expenses" ADD CONSTRAINT "finance_expenses_payment_account_fk" FOREIGN KEY ("organization_id","payment_account_id") REFERENCES "public"."finance_accounts"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_invoice_lines" ADD CONSTRAINT "finance_invoice_lines_invoice_fk" FOREIGN KEY ("organization_id","invoice_id") REFERENCES "public"."finance_invoices"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_invoice_lines" ADD CONSTRAINT "finance_invoice_lines_revenue_fk" FOREIGN KEY ("organization_id","revenue_account_id") REFERENCES "public"."finance_accounts"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_invoice_payments" ADD CONSTRAINT "finance_invoice_payments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_invoice_payments" ADD CONSTRAINT "finance_invoice_payments_invoice_fk" FOREIGN KEY ("organization_id","invoice_id") REFERENCES "public"."finance_invoices"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_invoice_payments" ADD CONSTRAINT "finance_invoice_payments_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_invoice_payments" ADD CONSTRAINT "finance_invoice_payments_account_fk" FOREIGN KEY ("organization_id","account_id") REFERENCES "public"."finance_accounts"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_invoices" ADD CONSTRAINT "finance_invoices_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_invoices" ADD CONSTRAINT "finance_invoices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_invoices" ADD CONSTRAINT "finance_invoices_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_journal_lines" ADD CONSTRAINT "finance_journal_lines_journal_fk" FOREIGN KEY ("organization_id","journal_id") REFERENCES "public"."finance_journals"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_journal_lines" ADD CONSTRAINT "finance_journal_lines_account_fk" FOREIGN KEY ("organization_id","account_id") REFERENCES "public"."finance_accounts"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_journals" ADD CONSTRAINT "finance_journals_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_journals" ADD CONSTRAINT "finance_journals_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_journals" ADD CONSTRAINT "finance_journals_posted_by_users_id_fk" FOREIGN KEY ("posted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_journals" ADD CONSTRAINT "finance_journals_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_journals" ADD CONSTRAINT "finance_journals_period_fk" FOREIGN KEY ("organization_id","period_id") REFERENCES "public"."finance_periods"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_periods" ADD CONSTRAINT "finance_periods_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_periods" ADD CONSTRAINT "finance_periods_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "finance_accounts_org_code_unique" ON "finance_accounts" USING btree ("organization_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_accounts_org_id_unique" ON "finance_accounts" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "finance_accounts_org_type_idx" ON "finance_accounts" USING btree ("organization_id","account_type");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_bank_accounts_org_id_unique" ON "finance_bank_accounts" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "finance_bank_accounts_org_branch_idx" ON "finance_bank_accounts" USING btree ("organization_id","branch_id");--> statement-breakpoint
CREATE INDEX "finance_bank_transactions_org_bank_date_idx" ON "finance_bank_transactions" USING btree ("organization_id","bank_account_id","transaction_date");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_bank_transactions_journal_unique" ON "finance_bank_transactions" USING btree ("organization_id","bank_account_id","journal_id") WHERE "finance_bank_transactions"."journal_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "finance_bills_org_number_unique" ON "finance_bills" USING btree ("organization_id","bill_number");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_bills_org_id_unique" ON "finance_bills" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "finance_bills_org_branch_due_idx" ON "finance_bills" USING btree ("organization_id","branch_id","due_date");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_expenses_org_number_unique" ON "finance_expenses" USING btree ("organization_id","expense_number");--> statement-breakpoint
CREATE INDEX "finance_expenses_org_branch_date_idx" ON "finance_expenses" USING btree ("organization_id","branch_id","expense_date");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_invoices_org_number_unique" ON "finance_invoices" USING btree ("organization_id","invoice_number");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_invoices_org_id_unique" ON "finance_invoices" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "finance_invoices_org_branch_due_idx" ON "finance_invoices" USING btree ("organization_id","branch_id","due_date");--> statement-breakpoint
CREATE INDEX "finance_journal_lines_org_account_idx" ON "finance_journal_lines" USING btree ("organization_id","account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_journals_org_number_unique" ON "finance_journals" USING btree ("organization_id","journal_number");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_journals_org_id_unique" ON "finance_journals" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "finance_journals_org_branch_date_idx" ON "finance_journals" USING btree ("organization_id","branch_id","entry_date");--> statement-breakpoint
CREATE INDEX "finance_journals_source_idx" ON "finance_journals" USING btree ("organization_id","source_type","source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_periods_org_name_unique" ON "finance_periods" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_periods_org_id_unique" ON "finance_periods" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "finance_periods_org_dates_idx" ON "finance_periods" USING btree ("organization_id","start_date","end_date");