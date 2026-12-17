CREATE TABLE "inventory_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"category_id" uuid,
	"unit_id" uuid NOT NULL,
	"sku" varchar(80) NOT NULL,
	"barcode" varchar(120),
	"name" varchar(180) NOT NULL,
	"description" text,
	"cost_price" numeric(14, 2) DEFAULT '0' NOT NULL,
	"selling_price" numeric(14, 2) DEFAULT '0' NOT NULL,
	"reorder_level" numeric(14, 3) DEFAULT '0' NOT NULL,
	"track_inventory" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_products_cost_nonnegative" CHECK ("inventory_products"."cost_price" >= 0),
	CONSTRAINT "inventory_products_selling_nonnegative" CHECK ("inventory_products"."selling_price" >= 0),
	CONSTRAINT "inventory_products_reorder_nonnegative" CHECK ("inventory_products"."reorder_level" >= 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_stock_balances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity_on_hand" numeric(14, 3) DEFAULT '0' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_stock_balances_quantity_nonnegative" CHECK ("inventory_stock_balances"."quantity_on_hand" >= 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_stock_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"movement_type" varchar(40) NOT NULL,
	"quantity_change" numeric(14, 3) NOT NULL,
	"quantity_before" numeric(14, 3) NOT NULL,
	"quantity_after" numeric(14, 3) NOT NULL,
	"reason" varchar(500) NOT NULL,
	"reference_type" varchar(50),
	"reference_id" varchar(120),
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_stock_movements_change_nonzero" CHECK ("inventory_stock_movements"."quantity_change" <> 0),
	CONSTRAINT "inventory_stock_movements_after_nonnegative" CHECK ("inventory_stock_movements"."quantity_after" >= 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"abbreviation" varchar(20) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "inventory_categories" ADD CONSTRAINT "inventory_categories_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_categories" ADD CONSTRAINT "inventory_categories_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_products" ADD CONSTRAINT "inventory_products_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_products" ADD CONSTRAINT "inventory_products_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_products" ADD CONSTRAINT "inventory_products_category_org_fk" FOREIGN KEY ("organization_id","category_id") REFERENCES "public"."inventory_categories"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_products" ADD CONSTRAINT "inventory_products_unit_org_fk" FOREIGN KEY ("organization_id","unit_id") REFERENCES "public"."inventory_units"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stock_balances" ADD CONSTRAINT "inventory_stock_balances_branch_org_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stock_balances" ADD CONSTRAINT "inventory_stock_balances_product_org_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."inventory_products"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stock_movements" ADD CONSTRAINT "inventory_stock_movements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stock_movements" ADD CONSTRAINT "inventory_stock_movements_branch_org_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stock_movements" ADD CONSTRAINT "inventory_stock_movements_product_org_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."inventory_products"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_units" ADD CONSTRAINT "inventory_units_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_units" ADD CONSTRAINT "inventory_units_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_categories_org_name_unique" ON "inventory_categories" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_categories_org_id_unique" ON "inventory_categories" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "inventory_categories_org_active_idx" ON "inventory_categories" USING btree ("organization_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_products_org_sku_unique" ON "inventory_products" USING btree ("organization_id","sku");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_products_org_id_unique" ON "inventory_products" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_products_org_barcode_unique" ON "inventory_products" USING btree ("organization_id","barcode") WHERE "inventory_products"."barcode" is not null;--> statement-breakpoint
CREATE INDEX "inventory_products_org_active_name_idx" ON "inventory_products" USING btree ("organization_id","is_active","name");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_stock_balances_org_branch_product_unique" ON "inventory_stock_balances" USING btree ("organization_id","branch_id","product_id");--> statement-breakpoint
CREATE INDEX "inventory_stock_balances_org_branch_idx" ON "inventory_stock_balances" USING btree ("organization_id","branch_id");--> statement-breakpoint
CREATE INDEX "inventory_stock_movements_org_branch_created_idx" ON "inventory_stock_movements" USING btree ("organization_id","branch_id","created_at");--> statement-breakpoint
CREATE INDEX "inventory_stock_movements_org_product_created_idx" ON "inventory_stock_movements" USING btree ("organization_id","product_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_units_org_abbreviation_unique" ON "inventory_units" USING btree ("organization_id","abbreviation");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_units_org_id_unique" ON "inventory_units" USING btree ("organization_id","id");