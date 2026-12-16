CREATE TYPE "public"."audit_outcome" AS ENUM('success', 'failure');
--> statement-breakpoint
CREATE TYPE "public"."billing_interval" AS ENUM('monthly', 'yearly');
--> statement-breakpoint
CREATE TYPE "public"."branch_status" AS ENUM('active', 'inactive');
--> statement-breakpoint
CREATE TYPE "public"."membership_access_scope" AS ENUM('organization', 'assigned_branches');
--> statement-breakpoint
CREATE TYPE "public"."membership_status" AS ENUM('invited', 'active', 'suspended', 'removed');
--> statement-breakpoint
CREATE TYPE "public"."organization_module_status" AS ENUM('enabled', 'disabled');
--> statement-breakpoint
CREATE TYPE "public"."organization_status" AS ENUM('active', 'suspended', 'archived');
--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('trialing', 'active', 'past_due', 'canceled', 'expired');
--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('active', 'invited', 'suspended');
--> statement-breakpoint
CREATE TABLE "membership_branches" (
    "organization_id" uuid NOT NULL,
    "membership_id" uuid NOT NULL,
    "branch_id" uuid NOT NULL,
    "assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "membership_branches_organization_id_membership_id_branch_id_pk" PRIMARY KEY (
        "organization_id",
        "membership_id",
        "branch_id"
    )
);
--> statement-breakpoint
CREATE TABLE "membership_roles" (
    "organization_id" uuid NOT NULL,
    "membership_id" uuid NOT NULL,
    "role_id" uuid NOT NULL,
    "branch_id" uuid,
    "assigned_by" uuid,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "permissions" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid () NOT NULL,
    "module_id" uuid,
    "key" varchar(150) NOT NULL,
    "name" varchar(150) NOT NULL,
    "description" text,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
    "organization_id" uuid NOT NULL,
    "role_id" uuid NOT NULL,
    "permission_id" uuid NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "role_permissions_role_id_permission_id_pk" PRIMARY KEY ("role_id", "permission_id")
);
--> statement-breakpoint
CREATE TABLE "roles" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid () NOT NULL,
    "organization_id" uuid NOT NULL,
    "name" varchar(100) NOT NULL,
    "description" text,
    "is_system" boolean DEFAULT false NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid () NOT NULL,
    "organization_id" uuid,
    "user_id" uuid,
    "branch_id" uuid,
    "module_id" uuid,
    "action" varchar(150) NOT NULL,
    "entity_type" varchar(150),
    "entity_id" varchar(150),
    "previous_values" jsonb,
    "new_values" jsonb,
    "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
    "request_id" varchar(150),
    "outcome" "audit_outcome" DEFAULT 'success' NOT NULL,
    "ip_address" varchar(100),
    "user_agent" text,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_administrators" (
    "user_id" uuid PRIMARY KEY NOT NULL,
    "access_level" varchar(50) DEFAULT 'super_admin' NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid () NOT NULL,
    "first_name" varchar(100) NOT NULL,
    "last_name" varchar(100) NOT NULL,
    "email" varchar(255) NOT NULL,
    "password_hash" text,
    "phone" varchar(30),
    "status" "user_status" DEFAULT 'invited' NOT NULL,
    "email_verified_at" timestamp with time zone,
    "last_login_at" timestamp with time zone,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "branches" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid () NOT NULL,
    "organization_id" uuid NOT NULL,
    "code" varchar(50) NOT NULL,
    "name" varchar(150) NOT NULL,
    "description" text,
    "email" varchar(255),
    "phone" varchar(30),
    "address" text,
    "is_headquarters" boolean DEFAULT false NOT NULL,
    "status" "branch_status" DEFAULT 'active' NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization_memberships" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid () NOT NULL,
    "organization_id" uuid NOT NULL,
    "user_id" uuid NOT NULL,
    "status" "membership_status" DEFAULT 'invited' NOT NULL,
    "access_scope" "membership_access_scope" DEFAULT 'organization' NOT NULL,
    "invited_by" uuid,
    "joined_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizations" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid () NOT NULL,
    "name" varchar(200) NOT NULL,
    "legal_name" varchar(255),
    "slug" varchar(100) NOT NULL,
    "email" varchar(255),
    "phone" varchar(30),
    "website" varchar(255),
    "country_code" varchar(2) NOT NULL,
    "default_currency" varchar(3) NOT NULL,
    "timezone" varchar(100) DEFAULT 'UTC' NOT NULL,
    "status" "organization_status" DEFAULT 'active' NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "modules" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid () NOT NULL,
    "key" varchar(100) NOT NULL,
    "name" varchar(150) NOT NULL,
    "description" text,
    "is_core" boolean DEFAULT false NOT NULL,
    "is_available" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization_modules" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid () NOT NULL,
    "organization_id" uuid NOT NULL,
    "module_id" uuid NOT NULL,
    "status" "organization_module_status" DEFAULT 'disabled' NOT NULL,
    "activated_at" timestamp with time zone,
    "deactivated_at" timestamp with time zone,
    "activated_by" uuid,
    "deactivated_by" uuid,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization_subscriptions" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid () NOT NULL,
    "organization_id" uuid NOT NULL,
    "plan_id" uuid NOT NULL,
    "status" "subscription_status" DEFAULT 'trialing' NOT NULL,
    "start_at" timestamp with time zone DEFAULT now() NOT NULL,
    "current_period_start" timestamp with time zone,
    "current_period_end" timestamp with time zone,
    "trial_ends_at" timestamp with time zone,
    "canceled_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_modules" (
    "plan_id" uuid NOT NULL,
    "module_id" uuid NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "plan_modules_plan_id_module_id_pk" PRIMARY KEY ("plan_id", "module_id")
);
--> statement-breakpoint
CREATE TABLE "subscription_plans" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid () NOT NULL,
    "name" varchar(120) NOT NULL,
    "key" varchar(80) NOT NULL,
    "description" text,
    "price" numeric(12, 2) NOT NULL,
    "currency" varchar(3) NOT NULL,
    "billing_interval" "billing_interval" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

CREATE UNIQUE INDEX "branches_organization_id_unique" ON "branches" USING btree ("organization_id", "id");
--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_organization_id_unique" ON "organization_memberships" USING btree ("organization_id", "id");
--> statement-breakpoint
CREATE UNIQUE INDEX "roles_organization_id_unique" ON "roles" USING btree ("organization_id", "id");
--> statement-breakpoint

ALTER TABLE "membership_branches"
ADD CONSTRAINT "membership_branches_membership_fk" FOREIGN KEY (
    "organization_id",
    "membership_id"
) REFERENCES "public"."organization_memberships" ("organization_id", "id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "membership_branches"
ADD CONSTRAINT "membership_branches_branch_fk" FOREIGN KEY (
    "organization_id",
    "branch_id"
) REFERENCES "public"."branches" ("organization_id", "id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "membership_roles"
ADD CONSTRAINT "membership_roles_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."users" ("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "membership_roles"
ADD CONSTRAINT "membership_roles_membership_fk" FOREIGN KEY (
    "organization_id",
    "membership_id"
) REFERENCES "public"."organization_memberships" ("organization_id", "id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "membership_roles"
ADD CONSTRAINT "membership_roles_role_fk" FOREIGN KEY ("organization_id", "role_id") REFERENCES "public"."roles" ("organization_id", "id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "membership_roles"
ADD CONSTRAINT "membership_roles_branch_fk" FOREIGN KEY (
    "organization_id",
    "branch_id"
) REFERENCES "public"."branches" ("organization_id", "id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "permissions"
ADD CONSTRAINT "permissions_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "role_permissions"
ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "role_permissions"
ADD CONSTRAINT "role_permissions_role_fk" FOREIGN KEY ("organization_id", "role_id") REFERENCES "public"."roles" ("organization_id", "id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "roles"
ADD CONSTRAINT "roles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "audit_logs"
ADD CONSTRAINT "audit_logs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "audit_logs"
ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "audit_logs"
ADD CONSTRAINT "audit_logs_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "audit_logs"
ADD CONSTRAINT "audit_logs_branch_fk" FOREIGN KEY (
    "organization_id",
    "branch_id"
) REFERENCES "public"."branches" ("organization_id", "id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "platform_administrators"
ADD CONSTRAINT "platform_administrators_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "branches"
ADD CONSTRAINT "branches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "organization_memberships"
ADD CONSTRAINT "organization_memberships_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "organization_memberships"
ADD CONSTRAINT "organization_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "organization_memberships"
ADD CONSTRAINT "organization_memberships_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users" ("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "organization_modules"
ADD CONSTRAINT "organization_modules_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "organization_modules"
ADD CONSTRAINT "organization_modules_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "organization_modules"
ADD CONSTRAINT "organization_modules_activated_by_users_id_fk" FOREIGN KEY ("activated_by") REFERENCES "public"."users" ("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "organization_modules"
ADD CONSTRAINT "organization_modules_deactivated_by_users_id_fk" FOREIGN KEY ("deactivated_by") REFERENCES "public"."users" ("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "organization_subscriptions"
ADD CONSTRAINT "organization_subscriptions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "organization_subscriptions"
ADD CONSTRAINT "organization_subscriptions_plan_id_subscription_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "plan_modules"
ADD CONSTRAINT "plan_modules_plan_id_subscription_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans" ("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "plan_modules"
ADD CONSTRAINT "plan_modules_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules" ("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "membership_roles_assignment_unique" ON "membership_roles" USING btree (
    "organization_id",
    "membership_id",
    "role_id",
    coalesce(
        "branch_id",
        '00000000-0000-0000-0000-000000000000'::uuid
    )
);
--> statement-breakpoint
CREATE INDEX "membership_roles_membership_idx" ON "membership_roles" USING btree (
    "organization_id",
    "membership_id"
);
--> statement-breakpoint
CREATE INDEX "membership_roles_role_idx" ON "membership_roles" USING btree ("organization_id", "role_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "permissions_key_unique" ON "permissions" USING btree ("key");
--> statement-breakpoint
CREATE INDEX "permissions_module_idx" ON "permissions" USING btree ("module_id");
--> statement-breakpoint
CREATE INDEX "role_permissions_organization_idx" ON "role_permissions" USING btree ("organization_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "roles_organization_name_unique" ON "roles" USING btree ("organization_id", "name");
--> statement-breakpoint
CREATE INDEX "roles_organization_idx" ON "roles" USING btree ("organization_id");
--> statement-breakpoint
CREATE INDEX "audit_logs_organization_date_idx" ON "audit_logs" USING btree (
    "organization_id",
    "created_at"
);
--> statement-breakpoint
CREATE INDEX "audit_logs_user_date_idx" ON "audit_logs" USING btree ("user_id", "created_at");
--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" USING btree ("entity_type", "entity_id");
--> statement-breakpoint
CREATE INDEX "audit_logs_module_date_idx" ON "audit_logs" USING btree ("module_id", "created_at");
--> statement-breakpoint
CREATE INDEX "audit_logs_request_idx" ON "audit_logs" USING btree ("request_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "users" USING btree (lower("email"));
--> statement-breakpoint
CREATE UNIQUE INDEX "branches_organization_code_unique" ON "branches" USING btree ("organization_id", "code");
--> statement-breakpoint
CREATE INDEX "branches_organization_status_idx" ON "branches" USING btree ("organization_id", "status");
--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_organization_user_unique" ON "organization_memberships" USING btree ("organization_id", "user_id");
--> statement-breakpoint
CREATE INDEX "memberships_user_idx" ON "organization_memberships" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "memberships_organization_status_idx" ON "organization_memberships" USING btree ("organization_id", "status");
--> statement-breakpoint
CREATE UNIQUE INDEX "organizations_slug_unique" ON "organizations" USING btree ("slug");
--> statement-breakpoint
CREATE UNIQUE INDEX "organizations_id_unique" ON "organizations" USING btree ("id");
--> statement-breakpoint
CREATE INDEX "organizations_status_idx" ON "organizations" USING btree ("status");
--> statement-breakpoint
CREATE UNIQUE INDEX "modules_key_unique" ON "modules" USING btree ("key");
--> statement-breakpoint
CREATE UNIQUE INDEX "organization_modules_unique" ON "organization_modules" USING btree (
    "organization_id",
    "module_id"
);
--> statement-breakpoint
CREATE INDEX "organization_modules_status_idx" ON "organization_modules" USING btree ("organization_id", "status");
--> statement-breakpoint
CREATE INDEX "organization_subscriptions_organization_idx" ON "organization_subscriptions" USING btree ("organization_id");
--> statement-breakpoint
CREATE INDEX "organization_subscriptions_status_idx" ON "organization_subscriptions" USING btree ("organization_id", "status");
--> statement-breakpoint
CREATE UNIQUE INDEX "subscription_plans_key_unique" ON "subscription_plans" USING btree ("key");

-- Prevent modification of historical audit records.

CREATE OR REPLACE FUNCTION prevent_audit_log_modification()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Audit logs are append-only records.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_prevent_update_delete
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW
EXECUTE FUNCTION prevent_audit_log_modification();

CREATE TRIGGER audit_logs_prevent_truncate
BEFORE TRUNCATE ON audit_logs
FOR EACH STATEMENT
EXECUTE FUNCTION prevent_audit_log_modification();

-- Initial SAANE business module catalogue.

INSERT INTO
    modules (
        key,
        name,
        description,
        is_core,
        is_available
    )
VALUES (
        'inventory',
        'Inventory Management',
        'Products, warehouses, stock movements and inventory valuation.',
        false,
        true
    ),
    (
        'pos',
        'POS and Sales',
        'Point of sale, checkout, sales transactions and receipts.',
        false,
        true
    ),
    (
        'finance',
        'Finance and Accounting',
        'Accounting, financial records, invoicing and reporting.',
        false,
        true
    ),
    (
        'crm',
        'Customer Relationship Management',
        'Customer profiles, leads, opportunities and follow-ups.',
        false,
        true
    ),
    (
        'procurement',
        'Procurement',
        'Suppliers, purchase requests, purchase orders and goods received.',
        false,
        true
    ),
    (
        'hr',
        'Human Resources',
        'Employees, departments, attendance, leave and payroll.',
        false,
        true
    )
ON CONFLICT (key) DO NOTHING;