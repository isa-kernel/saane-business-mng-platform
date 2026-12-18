CREATE TABLE "hr_attendance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"work_date" date NOT NULL,
	"clock_in" timestamp with time zone,
	"clock_out" timestamp with time zone,
	"status" varchar(15) DEFAULT 'present' NOT NULL,
	"notes" text,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_attendance_status_check" CHECK ("hr_attendance"."status" in ('present','late','absent','half_day','remote')),
	CONSTRAINT "hr_attendance_time_check" CHECK ("hr_attendance"."clock_out" is null or "hr_attendance"."clock_in" is not null and "hr_attendance"."clock_out" >= "hr_attendance"."clock_in")
);
--> statement-breakpoint
CREATE TABLE "hr_departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"code" varchar(30) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hr_employee_pay_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"component_id" uuid NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_employee_components_amount_check" CHECK ("hr_employee_pay_components"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "hr_employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"employee_number" varchar(50) NOT NULL,
	"user_id" uuid,
	"department_id" uuid,
	"job_title_id" uuid,
	"first_name" varchar(100) NOT NULL,
	"last_name" varchar(100) NOT NULL,
	"email" varchar(255),
	"phone" varchar(40),
	"employment_type" varchar(20) DEFAULT 'permanent' NOT NULL,
	"employment_status" varchar(20) DEFAULT 'active' NOT NULL,
	"hire_date" date NOT NULL,
	"termination_date" date,
	"emergency_contact_name" varchar(180),
	"emergency_contact_phone" varchar(40),
	"notes" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_employees_type_check" CHECK ("hr_employees"."employment_type" in ('permanent','contract','temporary','casual','intern')),
	CONSTRAINT "hr_employees_status_check" CHECK ("hr_employees"."employment_status" in ('active','on_leave','suspended','terminated'))
);
--> statement-breakpoint
CREATE TABLE "hr_employment_contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"contract_type" varchar(20) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"basic_salary" numeric(16, 2) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"pay_frequency" varchar(15) DEFAULT 'monthly' NOT NULL,
	"status" varchar(12) DEFAULT 'active' NOT NULL,
	"notes" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_contracts_salary_check" CHECK ("hr_employment_contracts"."basic_salary" >= 0),
	CONSTRAINT "hr_contracts_type_check" CHECK ("hr_employment_contracts"."contract_type" in ('permanent','fixed_term','casual','internship')),
	CONSTRAINT "hr_contracts_frequency_check" CHECK ("hr_employment_contracts"."pay_frequency" in ('monthly','weekly','biweekly')),
	CONSTRAINT "hr_contracts_status_check" CHECK ("hr_employment_contracts"."status" in ('active','expired','terminated'))
);
--> statement-breakpoint
CREATE TABLE "hr_job_titles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"code" varchar(30) NOT NULL,
	"title" varchar(140) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hr_leave_balances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"leave_year" integer NOT NULL,
	"allocated_days" numeric(7, 2) NOT NULL,
	"used_days" numeric(7, 2) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_leave_balances_values_check" CHECK ("hr_leave_balances"."allocated_days" >= 0 and "hr_leave_balances"."used_days" >= 0 and "hr_leave_balances"."used_days" <= "hr_leave_balances"."allocated_days")
);
--> statement-breakpoint
CREATE TABLE "hr_leave_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"days_requested" numeric(7, 2) NOT NULL,
	"reason" text,
	"status" varchar(12) DEFAULT 'pending' NOT NULL,
	"decision_reason" varchar(500),
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_leave_requests_dates_check" CHECK ("hr_leave_requests"."end_date" >= "hr_leave_requests"."start_date" and "hr_leave_requests"."days_requested" > 0),
	CONSTRAINT "hr_leave_requests_status_check" CHECK ("hr_leave_requests"."status" in ('pending','approved','rejected','cancelled'))
);
--> statement-breakpoint
CREATE TABLE "hr_leave_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"code" varchar(30) NOT NULL,
	"name" varchar(100) NOT NULL,
	"annual_allowance" numeric(7, 2) DEFAULT '0' NOT NULL,
	"is_paid" boolean DEFAULT true NOT NULL,
	"requires_approval" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_leave_types_allowance_check" CHECK ("hr_leave_types"."annual_allowance" >= 0)
);
--> statement-breakpoint
CREATE TABLE "hr_pay_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"code" varchar(30) NOT NULL,
	"name" varchar(120) NOT NULL,
	"component_type" varchar(12) NOT NULL,
	"is_taxable" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_pay_components_type_check" CHECK ("hr_pay_components"."component_type" in ('earning','deduction'))
);
--> statement-breakpoint
CREATE TABLE "hr_payroll_line_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"payroll_run_line_id" uuid NOT NULL,
	"component_id" uuid NOT NULL,
	"component_name" varchar(120) NOT NULL,
	"component_type" varchar(12) NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	CONSTRAINT "hr_payroll_line_components_type_check" CHECK ("hr_payroll_line_components"."component_type" in ('earning','deduction')),
	CONSTRAINT "hr_payroll_line_components_amount_check" CHECK ("hr_payroll_line_components"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "hr_payroll_run_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"payroll_run_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"employee_number" varchar(50) NOT NULL,
	"employee_name" varchar(220) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"basic_pay" numeric(16, 2) NOT NULL,
	"earnings_total" numeric(16, 2) NOT NULL,
	"deductions_total" numeric(16, 2) NOT NULL,
	"gross_pay" numeric(16, 2) NOT NULL,
	"net_pay" numeric(16, 2) NOT NULL,
	CONSTRAINT "hr_payroll_run_lines_values_check" CHECK ("hr_payroll_run_lines"."basic_pay" >= 0 and "hr_payroll_run_lines"."earnings_total" >= 0 and "hr_payroll_run_lines"."deductions_total" >= 0 and "hr_payroll_run_lines"."gross_pay" >= 0 and "hr_payroll_run_lines"."net_pay" >= 0)
);
--> statement-breakpoint
CREATE TABLE "hr_payroll_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"run_number" varchar(60) NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"payment_date" date NOT NULL,
	"currency" varchar(3) NOT NULL,
	"status" varchar(12) DEFAULT 'draft' NOT NULL,
	"employee_count" integer DEFAULT 0 NOT NULL,
	"gross_total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"deduction_total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"net_total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"created_by" uuid NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"paid_by" uuid,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_payroll_runs_dates_check" CHECK ("hr_payroll_runs"."period_end" >= "hr_payroll_runs"."period_start"),
	CONSTRAINT "hr_payroll_runs_status_check" CHECK ("hr_payroll_runs"."status" in ('draft','submitted','approved','paid','cancelled'))
);
--> statement-breakpoint
CREATE TABLE "hr_shift_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"shift_id" uuid NOT NULL,
	"work_date" date NOT NULL,
	"assigned_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hr_shifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"code" varchar(30) NOT NULL,
	"name" varchar(120) NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"break_minutes" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_shifts_break_check" CHECK ("hr_shifts"."break_minutes" >= 0 and "hr_shifts"."break_minutes" <= 600)
);
--> statement-breakpoint
ALTER TABLE "hr_attendance" ADD CONSTRAINT "hr_attendance_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_attendance" ADD CONSTRAINT "hr_attendance_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_attendance" ADD CONSTRAINT "hr_attendance_employee_fk" FOREIGN KEY ("organization_id","employee_id") REFERENCES "public"."hr_employees"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_departments" ADD CONSTRAINT "hr_departments_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employee_pay_components" ADD CONSTRAINT "hr_employee_pay_components_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employee_pay_components" ADD CONSTRAINT "hr_employee_components_employee_fk" FOREIGN KEY ("organization_id","employee_id") REFERENCES "public"."hr_employees"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employee_pay_components" ADD CONSTRAINT "hr_employee_components_component_fk" FOREIGN KEY ("organization_id","component_id") REFERENCES "public"."hr_pay_components"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employees" ADD CONSTRAINT "hr_employees_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employees" ADD CONSTRAINT "hr_employees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employees" ADD CONSTRAINT "hr_employees_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employees" ADD CONSTRAINT "hr_employees_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employees" ADD CONSTRAINT "hr_employees_department_fk" FOREIGN KEY ("organization_id","department_id") REFERENCES "public"."hr_departments"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employees" ADD CONSTRAINT "hr_employees_job_title_fk" FOREIGN KEY ("organization_id","job_title_id") REFERENCES "public"."hr_job_titles"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employment_contracts" ADD CONSTRAINT "hr_employment_contracts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employment_contracts" ADD CONSTRAINT "hr_contracts_employee_fk" FOREIGN KEY ("organization_id","employee_id") REFERENCES "public"."hr_employees"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_job_titles" ADD CONSTRAINT "hr_job_titles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_leave_balances" ADD CONSTRAINT "hr_leave_balances_employee_fk" FOREIGN KEY ("organization_id","employee_id") REFERENCES "public"."hr_employees"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_leave_balances" ADD CONSTRAINT "hr_leave_balances_type_fk" FOREIGN KEY ("organization_id","leave_type_id") REFERENCES "public"."hr_leave_types"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_leave_requests" ADD CONSTRAINT "hr_leave_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_leave_requests" ADD CONSTRAINT "hr_leave_requests_employee_fk" FOREIGN KEY ("organization_id","employee_id") REFERENCES "public"."hr_employees"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_leave_requests" ADD CONSTRAINT "hr_leave_requests_type_fk" FOREIGN KEY ("organization_id","leave_type_id") REFERENCES "public"."hr_leave_types"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_leave_types" ADD CONSTRAINT "hr_leave_types_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_pay_components" ADD CONSTRAINT "hr_pay_components_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_payroll_line_components" ADD CONSTRAINT "hr_payroll_line_components_line_fk" FOREIGN KEY ("organization_id","payroll_run_line_id") REFERENCES "public"."hr_payroll_run_lines"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_payroll_line_components" ADD CONSTRAINT "hr_payroll_line_components_component_fk" FOREIGN KEY ("organization_id","component_id") REFERENCES "public"."hr_pay_components"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_payroll_run_lines" ADD CONSTRAINT "hr_payroll_run_lines_run_fk" FOREIGN KEY ("organization_id","payroll_run_id") REFERENCES "public"."hr_payroll_runs"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_payroll_run_lines" ADD CONSTRAINT "hr_payroll_run_lines_employee_fk" FOREIGN KEY ("organization_id","employee_id") REFERENCES "public"."hr_employees"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_payroll_runs" ADD CONSTRAINT "hr_payroll_runs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_payroll_runs" ADD CONSTRAINT "hr_payroll_runs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_payroll_runs" ADD CONSTRAINT "hr_payroll_runs_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_payroll_runs" ADD CONSTRAINT "hr_payroll_runs_paid_by_users_id_fk" FOREIGN KEY ("paid_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_payroll_runs" ADD CONSTRAINT "hr_payroll_runs_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_shift_assignments" ADD CONSTRAINT "hr_shift_assignments_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_shift_assignments" ADD CONSTRAINT "hr_shift_assignments_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_shift_assignments" ADD CONSTRAINT "hr_shift_assignments_employee_fk" FOREIGN KEY ("organization_id","employee_id") REFERENCES "public"."hr_employees"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_shift_assignments" ADD CONSTRAINT "hr_shift_assignments_shift_fk" FOREIGN KEY ("organization_id","shift_id") REFERENCES "public"."hr_shifts"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_shifts" ADD CONSTRAINT "hr_shifts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_shifts" ADD CONSTRAINT "hr_shifts_branch_fk" FOREIGN KEY ("organization_id","branch_id") REFERENCES "public"."branches"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hr_attendance_employee_date_unique" ON "hr_attendance" USING btree ("organization_id","employee_id","work_date");--> statement-breakpoint
CREATE INDEX "hr_attendance_branch_date_idx" ON "hr_attendance" USING btree ("organization_id","branch_id","work_date");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_departments_org_code_unique" ON "hr_departments" USING btree ("organization_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_departments_org_id_unique" ON "hr_departments" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "hr_departments_org_name_idx" ON "hr_departments" USING btree ("organization_id","name");--> statement-breakpoint
CREATE INDEX "hr_employee_components_effective_idx" ON "hr_employee_pay_components" USING btree ("organization_id","employee_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_employees_org_number_unique" ON "hr_employees" USING btree ("organization_id","employee_number");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_employees_org_id_unique" ON "hr_employees" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "hr_employees_org_branch_status_idx" ON "hr_employees" USING btree ("organization_id","branch_id","employment_status");--> statement-breakpoint
CREATE INDEX "hr_contracts_employee_status_idx" ON "hr_employment_contracts" USING btree ("organization_id","employee_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_job_titles_org_code_unique" ON "hr_job_titles" USING btree ("organization_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_job_titles_org_id_unique" ON "hr_job_titles" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_leave_balances_employee_type_year_unique" ON "hr_leave_balances" USING btree ("organization_id","employee_id","leave_type_id","leave_year");--> statement-breakpoint
CREATE INDEX "hr_leave_requests_org_status_idx" ON "hr_leave_requests" USING btree ("organization_id","status","start_date");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_leave_types_org_code_unique" ON "hr_leave_types" USING btree ("organization_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_leave_types_org_id_unique" ON "hr_leave_types" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_pay_components_org_code_unique" ON "hr_pay_components" USING btree ("organization_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_pay_components_org_id_unique" ON "hr_pay_components" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_payroll_run_lines_employee_unique" ON "hr_payroll_run_lines" USING btree ("organization_id","payroll_run_id","employee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_payroll_runs_org_number_unique" ON "hr_payroll_runs" USING btree ("organization_id","run_number");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_payroll_runs_org_id_unique" ON "hr_payroll_runs" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_shift_assignments_employee_date_unique" ON "hr_shift_assignments" USING btree ("organization_id","employee_id","work_date");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_shifts_org_branch_code_unique" ON "hr_shifts" USING btree ("organization_id","branch_id","code");