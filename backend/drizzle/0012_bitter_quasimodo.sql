CREATE TABLE "crm_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"customer_id" uuid,
	"lead_id" uuid,
	"opportunity_id" uuid,
	"activity_type" varchar(20) NOT NULL,
	"subject" varchar(180) NOT NULL,
	"description" text,
	"activity_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"assigned_to" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_activities_type_check" CHECK ("crm_activities"."activity_type" in ('call','email','meeting','note','message'))
);
--> statement-breakpoint
CREATE TABLE "crm_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"name" varchar(180) NOT NULL,
	"job_title" varchar(120),
	"email" varchar(255),
	"phone" varchar(40),
	"is_primary" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crm_customer_group_members" (
	"organization_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crm_customer_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crm_customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"customer_code" varchar(50) NOT NULL,
	"customer_type" varchar(20) DEFAULT 'individual' NOT NULL,
	"name" varchar(180) NOT NULL,
	"legal_name" varchar(255),
	"email" varchar(255),
	"phone" varchar(40),
	"website" varchar(255),
	"tax_number" varchar(80),
	"source" varchar(80),
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"notes" text,
	"assigned_to" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_customers_type_check" CHECK ("crm_customers"."customer_type" in ('individual','business')),
	CONSTRAINT "crm_customers_status_check" CHECK ("crm_customers"."status" in ('active','inactive'))
);
--> statement-breakpoint
CREATE TABLE "crm_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"lead_number" varchar(50) NOT NULL,
	"company_name" varchar(180),
	"contact_name" varchar(180) NOT NULL,
	"email" varchar(255),
	"phone" varchar(40),
	"source" varchar(80),
	"status" varchar(20) DEFAULT 'new' NOT NULL,
	"rating" varchar(20) DEFAULT 'warm' NOT NULL,
	"estimated_value" numeric(16, 2) DEFAULT '0' NOT NULL,
	"currency" varchar(3) NOT NULL,
	"assigned_to" uuid,
	"customer_id" uuid,
	"notes" text,
	"converted_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_leads_status_check" CHECK ("crm_leads"."status" in ('new','contacted','qualified','unqualified','converted')),
	CONSTRAINT "crm_leads_rating_check" CHECK ("crm_leads"."rating" in ('cold','warm','hot')),
	CONSTRAINT "crm_leads_value_check" CHECK ("crm_leads"."estimated_value" >= 0)
);
--> statement-breakpoint
CREATE TABLE "crm_opportunities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"opportunity_number" varchar(50) NOT NULL,
	"name" varchar(180) NOT NULL,
	"customer_id" uuid,
	"lead_id" uuid,
	"pipeline_id" uuid NOT NULL,
	"stage_id" uuid NOT NULL,
	"amount" numeric(16, 2) DEFAULT '0' NOT NULL,
	"currency" varchar(3) NOT NULL,
	"expected_close_date" date,
	"status" varchar(15) DEFAULT 'open' NOT NULL,
	"assigned_to" uuid,
	"description" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_opportunities_amount_check" CHECK ("crm_opportunities"."amount" >= 0),
	CONSTRAINT "crm_opportunities_status_check" CHECK ("crm_opportunities"."status" in ('open','won','lost'))
);
--> statement-breakpoint
CREATE TABLE "crm_pipeline_stages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"pipeline_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"sort_order" integer NOT NULL,
	"probability" integer DEFAULT 0 NOT NULL,
	"is_won" boolean DEFAULT false NOT NULL,
	"is_lost" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_pipeline_stages_probability_check" CHECK ("crm_pipeline_stages"."probability" between 0 and 100),
	CONSTRAINT "crm_pipeline_stages_terminal_check" CHECK (not ("crm_pipeline_stages"."is_won" = true and "crm_pipeline_stages"."is_lost" = true))
);
--> statement-breakpoint
CREATE TABLE "crm_pipelines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crm_quote_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"description" varchar(300) NOT NULL,
	"quantity" numeric(14, 3) NOT NULL,
	"unit_price" numeric(16, 2) NOT NULL,
	"discount_amount" numeric(16, 2) DEFAULT '0' NOT NULL,
	"tax_amount" numeric(16, 2) DEFAULT '0' NOT NULL,
	"line_total" numeric(16, 2) NOT NULL,
	CONSTRAINT "crm_quote_lines_quantity_check" CHECK ("crm_quote_lines"."quantity" > 0),
	CONSTRAINT "crm_quote_lines_amounts_check" CHECK ("crm_quote_lines"."unit_price" >= 0 and "crm_quote_lines"."discount_amount" >= 0 and "crm_quote_lines"."tax_amount" >= 0 and "crm_quote_lines"."line_total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "crm_quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"quote_number" varchar(50) NOT NULL,
	"customer_id" uuid NOT NULL,
	"opportunity_id" uuid,
	"issue_date" date NOT NULL,
	"expiry_date" date NOT NULL,
	"currency" varchar(3) NOT NULL,
	"subtotal" numeric(16, 2) NOT NULL,
	"discount_total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"tax_total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"total" numeric(16, 2) NOT NULL,
	"status" varchar(15) DEFAULT 'draft' NOT NULL,
	"notes" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_quotes_status_check" CHECK ("crm_quotes"."status" in ('draft','sent','accepted','rejected','expired','cancelled')),
	CONSTRAINT "crm_quotes_amounts_check" CHECK ("crm_quotes"."subtotal" >= 0 and "crm_quotes"."discount_total" >= 0 and "crm_quotes"."tax_total" >= 0 and "crm_quotes"."total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "crm_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"customer_id" uuid,
	"lead_id" uuid,
	"opportunity_id" uuid,
	"title" varchar(180) NOT NULL,
	"description" text,
	"priority" varchar(12) DEFAULT 'normal' NOT NULL,
	"status" varchar(15) DEFAULT 'open' NOT NULL,
	"due_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"assigned_to" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_tasks_priority_check" CHECK ("crm_tasks"."priority" in ('low','normal','high','urgent')),
	CONSTRAINT "crm_tasks_status_check" CHECK ("crm_tasks"."status" in ('open','in_progress','completed','cancelled'))
);
--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "crm_activities_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "crm_activities_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "crm_activities_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "crm_activities_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "crm_activities_customer_fk" FOREIGN KEY ("organization_id","customer_id") REFERENCES "public"."crm_customers"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "crm_activities_lead_fk" FOREIGN KEY ("organization_id","lead_id") REFERENCES "public"."crm_leads"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "crm_activities_opportunity_fk" FOREIGN KEY ("organization_id","opportunity_id") REFERENCES "public"."crm_opportunities"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_contacts" ADD CONSTRAINT "crm_contacts_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_contacts" ADD CONSTRAINT "crm_contacts_customer_fk" FOREIGN KEY ("organization_id","customer_id") REFERENCES "public"."crm_customers"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_customer_group_members" ADD CONSTRAINT "crm_customer_group_members_group_fk" FOREIGN KEY ("organization_id","group_id") REFERENCES "public"."crm_customer_groups"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_customer_group_members" ADD CONSTRAINT "crm_customer_group_members_customer_fk" FOREIGN KEY ("organization_id","customer_id") REFERENCES "public"."crm_customers"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_customer_groups" ADD CONSTRAINT "crm_customer_groups_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_customers" ADD CONSTRAINT "crm_customers_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_customers" ADD CONSTRAINT "crm_customers_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_customers" ADD CONSTRAINT "crm_customers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_customers" ADD CONSTRAINT "crm_customers_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_customer_fk" FOREIGN KEY ("organization_id","customer_id") REFERENCES "public"."crm_customers"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "crm_opportunities_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "crm_opportunities_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "crm_opportunities_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "crm_opportunities_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "crm_opportunities_customer_fk" FOREIGN KEY ("organization_id","customer_id") REFERENCES "public"."crm_customers"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "crm_opportunities_lead_fk" FOREIGN KEY ("organization_id","lead_id") REFERENCES "public"."crm_leads"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "crm_opportunities_pipeline_fk" FOREIGN KEY ("organization_id","pipeline_id") REFERENCES "public"."crm_pipelines"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "crm_opportunities_stage_fk" FOREIGN KEY ("organization_id","stage_id") REFERENCES "public"."crm_pipeline_stages"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_pipeline_stages" ADD CONSTRAINT "crm_pipeline_stages_pipeline_fk" FOREIGN KEY ("organization_id","pipeline_id") REFERENCES "public"."crm_pipelines"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_pipelines" ADD CONSTRAINT "crm_pipelines_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_quote_lines" ADD CONSTRAINT "crm_quote_lines_quote_fk" FOREIGN KEY ("organization_id","quote_id") REFERENCES "public"."crm_quotes"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_quotes" ADD CONSTRAINT "crm_quotes_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_quotes" ADD CONSTRAINT "crm_quotes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_quotes" ADD CONSTRAINT "crm_quotes_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_quotes" ADD CONSTRAINT "crm_quotes_customer_fk" FOREIGN KEY ("organization_id","customer_id") REFERENCES "public"."crm_customers"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_quotes" ADD CONSTRAINT "crm_quotes_opportunity_fk" FOREIGN KEY ("organization_id","opportunity_id") REFERENCES "public"."crm_opportunities"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_tasks" ADD CONSTRAINT "crm_tasks_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_tasks" ADD CONSTRAINT "crm_tasks_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_tasks" ADD CONSTRAINT "crm_tasks_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_tasks" ADD CONSTRAINT "crm_tasks_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_tasks" ADD CONSTRAINT "crm_tasks_customer_fk" FOREIGN KEY ("organization_id","customer_id") REFERENCES "public"."crm_customers"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_tasks" ADD CONSTRAINT "crm_tasks_lead_fk" FOREIGN KEY ("organization_id","lead_id") REFERENCES "public"."crm_leads"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_tasks" ADD CONSTRAINT "crm_tasks_opportunity_fk" FOREIGN KEY ("organization_id","opportunity_id") REFERENCES "public"."crm_opportunities"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_activities_customer_idx" ON "crm_activities" USING btree ("organization_id","customer_id","activity_at");--> statement-breakpoint
CREATE INDEX "crm_activities_lead_idx" ON "crm_activities" USING btree ("organization_id","lead_id","activity_at");--> statement-breakpoint
CREATE INDEX "crm_contacts_customer_idx" ON "crm_contacts" USING btree ("organization_id","customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_customer_group_members_unique" ON "crm_customer_group_members" USING btree ("organization_id","group_id","customer_id");--> statement-breakpoint
CREATE INDEX "crm_customer_group_members_customer_idx" ON "crm_customer_group_members" USING btree ("organization_id","customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_customer_groups_org_name_unique" ON "crm_customer_groups" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_customer_groups_org_id_unique" ON "crm_customer_groups" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_customers_org_id_unique" ON "crm_customers" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_customers_org_code_unique" ON "crm_customers" USING btree ("organization_id","customer_code");--> statement-breakpoint
CREATE INDEX "crm_customers_org_branch_name_idx" ON "crm_customers" USING btree ("organization_id","branch_id","name");--> statement-breakpoint
CREATE INDEX "crm_customers_org_phone_idx" ON "crm_customers" USING btree ("organization_id","phone");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_leads_org_id_unique" ON "crm_leads" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_leads_org_number_unique" ON "crm_leads" USING btree ("organization_id","lead_number");--> statement-breakpoint
CREATE INDEX "crm_leads_org_branch_status_idx" ON "crm_leads" USING btree ("organization_id","branch_id","status");--> statement-breakpoint
CREATE INDEX "crm_leads_assignee_idx" ON "crm_leads" USING btree ("organization_id","assigned_to");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_opportunities_org_id_unique" ON "crm_opportunities" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_opportunities_org_number_unique" ON "crm_opportunities" USING btree ("organization_id","opportunity_number");--> statement-breakpoint
CREATE INDEX "crm_opportunities_org_branch_status_idx" ON "crm_opportunities" USING btree ("organization_id","branch_id","status");--> statement-breakpoint
CREATE INDEX "crm_opportunities_pipeline_stage_idx" ON "crm_opportunities" USING btree ("organization_id","pipeline_id","stage_id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_pipeline_stages_org_id_unique" ON "crm_pipeline_stages" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_pipeline_stages_order_unique" ON "crm_pipeline_stages" USING btree ("organization_id","pipeline_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_pipelines_org_id_unique" ON "crm_pipelines" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_pipelines_org_name_unique" ON "crm_pipelines" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_pipelines_one_default_idx" ON "crm_pipelines" USING btree ("organization_id") WHERE "crm_pipelines"."is_default" = true;--> statement-breakpoint
CREATE INDEX "crm_quote_lines_quote_idx" ON "crm_quote_lines" USING btree ("organization_id","quote_id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_quotes_org_id_unique" ON "crm_quotes" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_quotes_org_number_unique" ON "crm_quotes" USING btree ("organization_id","quote_number");--> statement-breakpoint
CREATE INDEX "crm_quotes_org_branch_date_idx" ON "crm_quotes" USING btree ("organization_id","branch_id","issue_date");--> statement-breakpoint
CREATE INDEX "crm_tasks_org_branch_due_idx" ON "crm_tasks" USING btree ("organization_id","branch_id","due_at");--> statement-breakpoint
CREATE INDEX "crm_tasks_assignee_status_idx" ON "crm_tasks" USING btree ("organization_id","assigned_to","status");