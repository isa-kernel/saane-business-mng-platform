CREATE TABLE "inventory_transfer_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"transfer_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"requested_quantity" numeric(14, 3) NOT NULL,
	"dispatched_quantity" numeric(14, 3) DEFAULT '0' NOT NULL,
	"received_quantity" numeric(14, 3) DEFAULT '0' NOT NULL,
	"discrepancy_reason" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_transfer_lines_requested_positive_check" CHECK ("inventory_transfer_lines"."requested_quantity" > 0),
	CONSTRAINT "inventory_transfer_lines_dispatched_nonnegative_check" CHECK ("inventory_transfer_lines"."dispatched_quantity" >= 0),
	CONSTRAINT "inventory_transfer_lines_received_nonnegative_check" CHECK ("inventory_transfer_lines"."received_quantity" >= 0),
	CONSTRAINT "inventory_transfer_lines_received_not_over_dispatched_check" CHECK ("inventory_transfer_lines"."received_quantity" <= "inventory_transfer_lines"."dispatched_quantity")
);
--> statement-breakpoint
CREATE TABLE "inventory_transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"transfer_number" varchar(60) NOT NULL,
	"from_branch_id" uuid NOT NULL,
	"to_branch_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'draft' NOT NULL,
	"notes" text,
	"created_by" uuid NOT NULL,
	"submitted_by" uuid,
	"submitted_at" timestamp with time zone,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"dispatched_by" uuid,
	"dispatched_at" timestamp with time zone,
	"received_by" uuid,
	"received_at" timestamp with time zone,
	"cancelled_by" uuid,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_transfers_different_branches_check" CHECK ("inventory_transfers"."from_branch_id" <> "inventory_transfers"."to_branch_id"),
	CONSTRAINT "inventory_transfers_status_check" CHECK ("inventory_transfers"."status" in ('draft','submitted','approved','dispatched','partially_received','received','cancelled'))
);
--> statement-breakpoint
ALTER TABLE "inventory_transfer_lines" ADD CONSTRAINT "inventory_transfer_lines_transfer_fk" FOREIGN KEY ("organization_id","transfer_id") REFERENCES "public"."inventory_transfers"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_transfer_lines" ADD CONSTRAINT "inventory_transfer_lines_product_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."inventory_products"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_dispatched_by_users_id_fk" FOREIGN KEY ("dispatched_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_received_by_users_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_from_branch_fk" FOREIGN KEY ("organization_id","from_branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_to_branch_fk" FOREIGN KEY ("organization_id","to_branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_transfer_lines_product_unique" ON "inventory_transfer_lines" USING btree ("organization_id","transfer_id","product_id");--> statement-breakpoint
CREATE INDEX "inventory_transfer_lines_transfer_idx" ON "inventory_transfer_lines" USING btree ("organization_id","transfer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_transfers_org_number_unique" ON "inventory_transfers" USING btree ("organization_id","transfer_number");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_transfers_org_id_unique" ON "inventory_transfers" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "inventory_transfers_org_from_created_idx" ON "inventory_transfers" USING btree ("organization_id","from_branch_id","created_at");--> statement-breakpoint
CREATE INDEX "inventory_transfers_org_to_created_idx" ON "inventory_transfers" USING btree ("organization_id","to_branch_id","created_at");--> statement-breakpoint
CREATE INDEX "inventory_transfers_org_status_idx" ON "inventory_transfers" USING btree ("organization_id","status");