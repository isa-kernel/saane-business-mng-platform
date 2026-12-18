CREATE TABLE "pos_receipt_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"display_name" varchar(180),
	"address" varchar(500),
	"phone" varchar(40),
	"email" varchar(255),
	"website" varchar(255),
	"logo_url" varchar(1000),
	"footer" text,
	"show_tax_breakdown" boolean DEFAULT true NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pos_returns" ADD COLUMN "decided_by" uuid;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD COLUMN "decided_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD COLUMN "decision_note" varchar(500);--> statement-breakpoint
ALTER TABLE "pos_receipt_settings" ADD CONSTRAINT "pos_receipt_settings_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_receipt_settings" ADD CONSTRAINT "pos_receipt_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_receipt_settings" ADD CONSTRAINT "pos_receipt_settings_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pos_receipt_settings_org_branch_unique" ON "pos_receipt_settings" USING btree ("organization_id","branch_id");--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_status_check" CHECK ("pos_returns"."status" in ('pending','completed','rejected'));