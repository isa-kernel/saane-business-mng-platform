CREATE TABLE "pos_cash_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"register_session_id" uuid NOT NULL,
	"movement_type" varchar(20) NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"reason" varchar(500) NOT NULL,
	"reference_type" varchar(40),
	"reference_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_cash_movements_type_check" CHECK ("pos_cash_movements"."movement_type" in ('cash_in','cash_out')),
	CONSTRAINT "pos_cash_movements_amount_positive" CHECK ("pos_cash_movements"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "pos_register_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"cashier_id" uuid NOT NULL,
	"status" varchar(20) DEFAULT 'open' NOT NULL,
	"opening_float" numeric(14, 2) DEFAULT '0' NOT NULL,
	"expected_cash" numeric(14, 2),
	"counted_cash" numeric(14, 2),
	"cash_difference" numeric(14, 2),
	"opening_note" varchar(500),
	"closing_note" varchar(500),
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_register_sessions_status_check" CHECK ("pos_register_sessions"."status" in ('open','closed')),
	CONSTRAINT "pos_register_sessions_opening_float_nonnegative" CHECK ("pos_register_sessions"."opening_float" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pos_return_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"return_id" uuid NOT NULL,
	"sale_line_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" numeric(14, 3) NOT NULL,
	"refund_amount" numeric(14, 2) NOT NULL,
	"restocked" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_return_lines_quantity_positive" CHECK ("pos_return_lines"."quantity" > 0),
	CONSTRAINT "pos_return_lines_refund_nonnegative" CHECK ("pos_return_lines"."refund_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pos_returns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"sale_id" uuid NOT NULL,
	"register_session_id" uuid NOT NULL,
	"return_number" varchar(50) NOT NULL,
	"status" varchar(20) DEFAULT 'completed' NOT NULL,
	"reason" varchar(500) NOT NULL,
	"refund_method" varchar(20) NOT NULL,
	"refund_reference" varchar(160),
	"refund_total" numeric(14, 2) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_returns_refund_method_check" CHECK ("pos_returns"."refund_method" in ('cash','mpesa','card','other')),
	CONSTRAINT "pos_returns_refund_positive" CHECK ("pos_returns"."refund_total" > 0)
);
--> statement-breakpoint
CREATE TABLE "pos_sale_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"sale_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"sku" varchar(80) NOT NULL,
	"product_name" varchar(180) NOT NULL,
	"unit_abbreviation" varchar(20) NOT NULL,
	"quantity" numeric(14, 3) NOT NULL,
	"returned_quantity" numeric(14, 3) DEFAULT '0' NOT NULL,
	"unit_price" numeric(14, 2) NOT NULL,
	"unit_cost" numeric(14, 2) NOT NULL,
	"discount_amount" numeric(14, 2) DEFAULT '0' NOT NULL,
	"line_total" numeric(14, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_sale_lines_quantity_positive" CHECK ("pos_sale_lines"."quantity" > 0),
	CONSTRAINT "pos_sale_lines_returned_valid" CHECK ("pos_sale_lines"."returned_quantity" >= 0 and "pos_sale_lines"."returned_quantity" <= "pos_sale_lines"."quantity"),
	CONSTRAINT "pos_sale_lines_amounts_nonnegative" CHECK ("pos_sale_lines"."unit_price" >= 0 and "pos_sale_lines"."unit_cost" >= 0 and "pos_sale_lines"."discount_amount" >= 0 and "pos_sale_lines"."line_total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pos_sale_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"sale_id" uuid NOT NULL,
	"method" varchar(20) NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"reference" varchar(160),
	"status" varchar(20) DEFAULT 'captured' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_sale_payments_method_check" CHECK ("pos_sale_payments"."method" in ('cash','mpesa','card','other')),
	CONSTRAINT "pos_sale_payments_status_check" CHECK ("pos_sale_payments"."status" in ('captured','voided')),
	CONSTRAINT "pos_sale_payments_amount_positive" CHECK ("pos_sale_payments"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "pos_sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"register_session_id" uuid NOT NULL,
	"sale_number" varchar(50) NOT NULL,
	"cashier_id" uuid NOT NULL,
	"status" varchar(30) DEFAULT 'completed' NOT NULL,
	"currency" varchar(3) NOT NULL,
	"customer_name" varchar(180),
	"customer_phone" varchar(40),
	"customer_email" varchar(255),
	"subtotal" numeric(14, 2) NOT NULL,
	"discount_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"tax_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"returned_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"change_due" numeric(14, 2) DEFAULT '0' NOT NULL,
	"notes" varchar(1000),
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"void_reason" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_sales_status_check" CHECK ("pos_sales"."status" in ('completed','partially_returned','returned','voided')),
	CONSTRAINT "pos_sales_amounts_nonnegative" CHECK ("pos_sales"."subtotal" >= 0 and "pos_sales"."discount_total" >= 0 and "pos_sales"."tax_total" >= 0 and "pos_sales"."total" >= 0 and "pos_sales"."returned_total" >= 0)
);
--> statement-breakpoint
ALTER TABLE "pos_cash_movements" ADD CONSTRAINT "pos_cash_movements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_cash_movements" ADD CONSTRAINT "pos_cash_movements_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_cash_movements" ADD CONSTRAINT "pos_cash_movements_session_fk" FOREIGN KEY ("organization_id","register_session_id") REFERENCES "public"."pos_register_sessions"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_register_sessions" ADD CONSTRAINT "pos_register_sessions_cashier_id_users_id_fk" FOREIGN KEY ("cashier_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_register_sessions" ADD CONSTRAINT "pos_register_sessions_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_register_sessions" ADD CONSTRAINT "pos_register_sessions_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_return_lines" ADD CONSTRAINT "pos_return_lines_return_fk" FOREIGN KEY ("organization_id","return_id") REFERENCES "public"."pos_returns"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_return_lines" ADD CONSTRAINT "pos_return_lines_sale_line_fk" FOREIGN KEY ("organization_id","sale_line_id") REFERENCES "public"."pos_sale_lines"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_return_lines" ADD CONSTRAINT "pos_return_lines_product_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."inventory_products"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_sale_fk" FOREIGN KEY ("organization_id","sale_id") REFERENCES "public"."pos_sales"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_session_fk" FOREIGN KEY ("organization_id","register_session_id") REFERENCES "public"."pos_register_sessions"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sale_lines" ADD CONSTRAINT "pos_sale_lines_sale_fk" FOREIGN KEY ("organization_id","sale_id") REFERENCES "public"."pos_sales"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sale_lines" ADD CONSTRAINT "pos_sale_lines_product_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."inventory_products"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sale_payments" ADD CONSTRAINT "pos_sale_payments_sale_fk" FOREIGN KEY ("organization_id","sale_id") REFERENCES "public"."pos_sales"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_cashier_id_users_id_fk" FOREIGN KEY ("cashier_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_session_fk" FOREIGN KEY ("organization_id","register_session_id") REFERENCES "public"."pos_register_sessions"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pos_cash_movements_session_idx" ON "pos_cash_movements" USING btree ("organization_id","register_session_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pos_register_sessions_org_id_unique" ON "pos_register_sessions" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "pos_register_sessions_one_open_per_cashier_branch" ON "pos_register_sessions" USING btree ("organization_id","branch_id","cashier_id") WHERE "pos_register_sessions"."status" = 'open';--> statement-breakpoint
CREATE INDEX "pos_register_sessions_org_branch_opened_idx" ON "pos_register_sessions" USING btree ("organization_id","branch_id","opened_at");--> statement-breakpoint
CREATE INDEX "pos_return_lines_return_idx" ON "pos_return_lines" USING btree ("organization_id","return_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pos_returns_org_number_unique" ON "pos_returns" USING btree ("organization_id","return_number");--> statement-breakpoint
CREATE UNIQUE INDEX "pos_returns_org_id_unique" ON "pos_returns" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "pos_returns_sale_idx" ON "pos_returns" USING btree ("organization_id","sale_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pos_sale_lines_org_id_unique" ON "pos_sale_lines" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "pos_sale_lines_sale_idx" ON "pos_sale_lines" USING btree ("organization_id","sale_id");--> statement-breakpoint
CREATE INDEX "pos_sale_payments_sale_idx" ON "pos_sale_payments" USING btree ("organization_id","sale_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pos_sales_org_id_unique" ON "pos_sales" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "pos_sales_org_number_unique" ON "pos_sales" USING btree ("organization_id","sale_number");--> statement-breakpoint
CREATE INDEX "pos_sales_org_branch_completed_idx" ON "pos_sales" USING btree ("organization_id","branch_id","completed_at");--> statement-breakpoint
CREATE INDEX "pos_sales_org_cashier_completed_idx" ON "pos_sales" USING btree ("organization_id","cashier_id","completed_at");