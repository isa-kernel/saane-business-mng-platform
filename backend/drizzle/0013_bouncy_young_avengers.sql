CREATE TABLE "procurement_purchase_order_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"purchase_order_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"description" varchar(300) NOT NULL,
	"quantity" numeric(14, 3) NOT NULL,
	"received_quantity" numeric(14, 3) DEFAULT '0' NOT NULL,
	"unit_cost" numeric(16, 2) NOT NULL,
	"discount_amount" numeric(16, 2) DEFAULT '0' NOT NULL,
	"tax_amount" numeric(16, 2) DEFAULT '0' NOT NULL,
	"line_total" numeric(16, 2) NOT NULL,
	CONSTRAINT "procurement_po_lines_quantity_check" CHECK ("procurement_purchase_order_lines"."quantity" > 0 and "procurement_purchase_order_lines"."received_quantity" >= 0 and "procurement_purchase_order_lines"."received_quantity" <= "procurement_purchase_order_lines"."quantity"),
	CONSTRAINT "procurement_po_lines_cost_check" CHECK ("procurement_purchase_order_lines"."unit_cost" >= 0 and "procurement_purchase_order_lines"."discount_amount" >= 0 and "procurement_purchase_order_lines"."tax_amount" >= 0 and "procurement_purchase_order_lines"."line_total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "procurement_purchase_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"supplier_id" uuid NOT NULL,
	"order_number" varchar(60) NOT NULL,
	"order_date" date NOT NULL,
	"expected_date" date,
	"currency" varchar(3) NOT NULL,
	"subtotal" numeric(16, 2) DEFAULT '0' NOT NULL,
	"discount_total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"tax_total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"notes" text,
	"created_by" uuid NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procurement_po_status_check" CHECK ("procurement_purchase_orders"."status" in ('draft','submitted','approved','rejected','issued','partially_received','received','cancelled')),
	CONSTRAINT "procurement_po_totals_check" CHECK ("procurement_purchase_orders"."subtotal" >= 0 and "procurement_purchase_orders"."discount_total" >= 0 and "procurement_purchase_orders"."tax_total" >= 0 and "procurement_purchase_orders"."total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "procurement_receipt_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"receipt_id" uuid NOT NULL,
	"purchase_order_line_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity_received" numeric(14, 3) NOT NULL,
	CONSTRAINT "procurement_receipt_lines_qty_check" CHECK ("procurement_receipt_lines"."quantity_received" > 0)
);
--> statement-breakpoint
CREATE TABLE "procurement_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"purchase_order_id" uuid NOT NULL,
	"receipt_number" varchar(60) NOT NULL,
	"received_date" date NOT NULL,
	"delivery_note" varchar(120),
	"notes" text,
	"received_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "procurement_requisition_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"requisition_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"description" varchar(300) NOT NULL,
	"quantity" numeric(14, 3) NOT NULL,
	"estimated_unit_cost" numeric(16, 2) DEFAULT '0' NOT NULL,
	CONSTRAINT "procurement_requisition_lines_values_check" CHECK ("procurement_requisition_lines"."quantity" > 0 and "procurement_requisition_lines"."estimated_unit_cost" >= 0)
);
--> statement-breakpoint
CREATE TABLE "procurement_requisitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"request_number" varchar(60) NOT NULL,
	"requested_date" date NOT NULL,
	"required_date" date,
	"purpose" varchar(500) NOT NULL,
	"status" varchar(12) DEFAULT 'draft' NOT NULL,
	"created_by" uuid NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procurement_requisitions_status_check" CHECK ("procurement_requisitions"."status" in ('draft','submitted','approved','rejected','converted','cancelled'))
);
--> statement-breakpoint
CREATE TABLE "procurement_supplier_return_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"return_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" numeric(14, 3) NOT NULL,
	"unit_cost" numeric(16, 2) NOT NULL,
	CONSTRAINT "procurement_supplier_return_lines_qty_check" CHECK ("procurement_supplier_return_lines"."quantity" > 0 and "procurement_supplier_return_lines"."unit_cost" >= 0)
);
--> statement-breakpoint
CREATE TABLE "procurement_supplier_returns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"supplier_id" uuid NOT NULL,
	"purchase_order_id" uuid,
	"return_number" varchar(60) NOT NULL,
	"return_date" date NOT NULL,
	"reason" varchar(500) NOT NULL,
	"status" varchar(12) DEFAULT 'draft' NOT NULL,
	"created_by" uuid NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procurement_supplier_returns_status_check" CHECK ("procurement_supplier_returns"."status" in ('draft','submitted','approved','rejected','completed','cancelled'))
);
--> statement-breakpoint
CREATE TABLE "procurement_suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"code" varchar(50) NOT NULL,
	"name" varchar(180) NOT NULL,
	"contact_name" varchar(180),
	"email" varchar(255),
	"phone" varchar(40),
	"tax_number" varchar(80),
	"address" text,
	"payment_terms_days" numeric(5, 0) DEFAULT '0' NOT NULL,
	"notes" text,
	"status" varchar(12) DEFAULT 'active' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procurement_suppliers_status_check" CHECK ("procurement_suppliers"."status" in ('active','inactive'))
);
--> statement-breakpoint
ALTER TABLE "procurement_purchase_order_lines" ADD CONSTRAINT "procurement_po_lines_order_fk" FOREIGN KEY ("organization_id","purchase_order_id") REFERENCES "public"."procurement_purchase_orders"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_purchase_order_lines" ADD CONSTRAINT "procurement_po_lines_product_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."inventory_products"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_purchase_orders" ADD CONSTRAINT "procurement_purchase_orders_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_purchase_orders" ADD CONSTRAINT "procurement_purchase_orders_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_purchase_orders" ADD CONSTRAINT "procurement_purchase_orders_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_purchase_orders" ADD CONSTRAINT "procurement_po_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_purchase_orders" ADD CONSTRAINT "procurement_po_supplier_fk" FOREIGN KEY ("organization_id","supplier_id") REFERENCES "public"."procurement_suppliers"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_receipt_lines" ADD CONSTRAINT "procurement_receipt_lines_receipt_fk" FOREIGN KEY ("organization_id","receipt_id") REFERENCES "public"."procurement_receipts"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_receipt_lines" ADD CONSTRAINT "procurement_receipt_lines_po_line_fk" FOREIGN KEY ("organization_id","purchase_order_line_id") REFERENCES "public"."procurement_purchase_order_lines"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_receipt_lines" ADD CONSTRAINT "procurement_receipt_lines_product_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."inventory_products"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_receipts" ADD CONSTRAINT "procurement_receipts_received_by_users_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_receipts" ADD CONSTRAINT "procurement_receipts_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_receipts" ADD CONSTRAINT "procurement_receipts_order_fk" FOREIGN KEY ("organization_id","purchase_order_id") REFERENCES "public"."procurement_purchase_orders"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_requisition_lines" ADD CONSTRAINT "procurement_requisition_lines_request_fk" FOREIGN KEY ("organization_id","requisition_id") REFERENCES "public"."procurement_requisitions"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_requisition_lines" ADD CONSTRAINT "procurement_requisition_lines_product_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."inventory_products"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_requisitions" ADD CONSTRAINT "procurement_requisitions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_requisitions" ADD CONSTRAINT "procurement_requisitions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_requisitions" ADD CONSTRAINT "procurement_requisitions_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_requisitions" ADD CONSTRAINT "procurement_requisitions_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_supplier_return_lines" ADD CONSTRAINT "procurement_supplier_return_lines_return_fk" FOREIGN KEY ("organization_id","return_id") REFERENCES "public"."procurement_supplier_returns"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_supplier_return_lines" ADD CONSTRAINT "procurement_supplier_return_lines_product_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."inventory_products"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_supplier_returns" ADD CONSTRAINT "procurement_supplier_returns_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_supplier_returns" ADD CONSTRAINT "procurement_supplier_returns_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_supplier_returns" ADD CONSTRAINT "procurement_supplier_returns_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_supplier_returns" ADD CONSTRAINT "procurement_supplier_returns_supplier_fk" FOREIGN KEY ("organization_id","supplier_id") REFERENCES "public"."procurement_suppliers"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_supplier_returns" ADD CONSTRAINT "procurement_supplier_returns_po_fk" FOREIGN KEY ("organization_id","purchase_order_id") REFERENCES "public"."procurement_purchase_orders"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_suppliers" ADD CONSTRAINT "procurement_suppliers_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procurement_suppliers" ADD CONSTRAINT "procurement_suppliers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "procurement_po_lines_order_idx" ON "procurement_purchase_order_lines" USING btree ("organization_id","purchase_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "procurement_po_org_number_unique" ON "procurement_purchase_orders" USING btree ("organization_id","order_number");--> statement-breakpoint
CREATE UNIQUE INDEX "procurement_po_org_id_unique" ON "procurement_purchase_orders" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "procurement_po_org_branch_date_idx" ON "procurement_purchase_orders" USING btree ("organization_id","branch_id","order_date");--> statement-breakpoint
CREATE UNIQUE INDEX "procurement_receipts_org_number_unique" ON "procurement_receipts" USING btree ("organization_id","receipt_number");--> statement-breakpoint
CREATE UNIQUE INDEX "procurement_receipts_org_id_unique" ON "procurement_receipts" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "procurement_receipts_order_idx" ON "procurement_receipts" USING btree ("organization_id","purchase_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "procurement_requisitions_org_number_unique" ON "procurement_requisitions" USING btree ("organization_id","request_number");--> statement-breakpoint
CREATE UNIQUE INDEX "procurement_requisitions_org_id_unique" ON "procurement_requisitions" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "procurement_requisitions_org_branch_date_idx" ON "procurement_requisitions" USING btree ("organization_id","branch_id","requested_date");--> statement-breakpoint
CREATE UNIQUE INDEX "procurement_supplier_returns_org_number_unique" ON "procurement_supplier_returns" USING btree ("organization_id","return_number");--> statement-breakpoint
CREATE UNIQUE INDEX "procurement_supplier_returns_org_id_unique" ON "procurement_supplier_returns" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "procurement_suppliers_org_code_unique" ON "procurement_suppliers" USING btree ("organization_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "procurement_suppliers_org_id_unique" ON "procurement_suppliers" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "procurement_suppliers_org_name_idx" ON "procurement_suppliers" USING btree ("organization_id","name");