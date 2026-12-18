CREATE TABLE "procurement_bill_matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"purchase_order_id" uuid NOT NULL,
	"finance_bill_id" uuid NOT NULL,
	"supplier_invoice_reference" varchar(160) NOT NULL,
	"matched_amount" numeric(16, 2) NOT NULL,
	"matched_by" uuid NOT NULL,
	"matched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procurement_bill_matches_amount_check" CHECK ("procurement_bill_matches"."matched_amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "procurement_bill_matches" ADD CONSTRAINT "procurement_bill_matches_matched_by_users_id_fk" FOREIGN KEY ("matched_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_bill_matches" ADD CONSTRAINT "procurement_bill_matches_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_bill_matches" ADD CONSTRAINT "procurement_bill_matches_order_fk" FOREIGN KEY ("organization_id","purchase_order_id") REFERENCES "public"."procurement_purchase_orders"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_bill_matches" ADD CONSTRAINT "procurement_bill_matches_finance_bill_fk" FOREIGN KEY ("organization_id","finance_bill_id") REFERENCES "public"."finance_bills"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "procurement_bill_matches_org_bill_unique" ON "procurement_bill_matches" USING btree ("organization_id","finance_bill_id");--> statement-breakpoint
CREATE INDEX "procurement_bill_matches_order_idx" ON "procurement_bill_matches" USING btree ("organization_id","purchase_order_id");