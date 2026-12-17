CREATE TABLE "inventory_branch_reorder_levels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"reorder_level" numeric(14, 3) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_branch_reorder_level_nonnegative" CHECK ("inventory_branch_reorder_levels"."reorder_level" >= 0)
);
--> statement-breakpoint
ALTER TABLE "inventory_branch_reorder_levels" ADD CONSTRAINT "inventory_branch_reorder_levels_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_branch_reorder_levels" ADD CONSTRAINT "inventory_branch_reorder_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_branch_reorder_levels" ADD CONSTRAINT "inventory_branch_reorder_product_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."inventory_products"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_branch_reorder_org_branch_product_unique" ON "inventory_branch_reorder_levels" USING btree ("organization_id","branch_id","product_id");--> statement-breakpoint
CREATE INDEX "inventory_branch_reorder_org_branch_idx" ON "inventory_branch_reorder_levels" USING btree ("organization_id","branch_id");