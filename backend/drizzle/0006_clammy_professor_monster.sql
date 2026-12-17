CREATE TABLE "inventory_stocktake_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"stocktake_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"system_quantity" numeric(14, 3) NOT NULL,
	"counted_quantity" numeric(14, 3) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_stocktake_lines_system_quantity_nonnegative" CHECK ("inventory_stocktake_lines"."system_quantity" >= 0),
	CONSTRAINT "inventory_stocktake_lines_counted_quantity_nonnegative" CHECK ("inventory_stocktake_lines"."counted_quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_stocktakes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"stocktake_number" varchar(60) NOT NULL,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"notes" text,
	"created_by" uuid NOT NULL,
	"posted_by" uuid,
	"posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_stocktakes_status_check" CHECK ("inventory_stocktakes"."status" in ('draft', 'posted'))
);
--> statement-breakpoint
ALTER TABLE "inventory_stocktake_lines" ADD CONSTRAINT "inventory_stocktake_lines_stocktake_org_fk" FOREIGN KEY ("organization_id","stocktake_id") REFERENCES "public"."inventory_stocktakes"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stocktake_lines" ADD CONSTRAINT "inventory_stocktake_lines_product_org_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."inventory_products"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stocktakes" ADD CONSTRAINT "inventory_stocktakes_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stocktakes" ADD CONSTRAINT "inventory_stocktakes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stocktakes" ADD CONSTRAINT "inventory_stocktakes_posted_by_users_id_fk" FOREIGN KEY ("posted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stocktakes" ADD CONSTRAINT "inventory_stocktakes_branch_org_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_stocktake_lines_org_stocktake_product_unique" ON "inventory_stocktake_lines" USING btree ("organization_id","stocktake_id","product_id");--> statement-breakpoint
CREATE INDEX "inventory_stocktake_lines_stocktake_idx" ON "inventory_stocktake_lines" USING btree ("organization_id","stocktake_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_stocktakes_org_number_unique" ON "inventory_stocktakes" USING btree ("organization_id","stocktake_number");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_stocktakes_org_id_unique" ON "inventory_stocktakes" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "inventory_stocktakes_org_branch_created_idx" ON "inventory_stocktakes" USING btree ("organization_id","branch_id","created_at");--> statement-breakpoint
CREATE INDEX "inventory_stocktakes_org_status_idx" ON "inventory_stocktakes" USING btree ("organization_id","status");