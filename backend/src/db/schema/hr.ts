import { sql } from "drizzle-orm";
import {
  pgTable, uuid, varchar, text, date, timestamp, numeric, integer, boolean,
  time, index, uniqueIndex, foreignKey, check,
} from "drizzle-orm/pg-core";
import { organizations, branches } from "./organizations";
import { users } from "./users";

export const hrDepartments = pgTable("hr_departments", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  code: varchar("code", { length: 30 }).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  description: text("description"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("hr_departments_org_code_unique").on(t.organizationId, t.code),
  uniqueIndex("hr_departments_org_id_unique").on(t.organizationId, t.id),
  index("hr_departments_org_name_idx").on(t.organizationId, t.name),
]);

export const hrJobTitles = pgTable("hr_job_titles", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  code: varchar("code", { length: 30 }).notNull(),
  title: varchar("title", { length: 140 }).notNull(),
  description: text("description"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("hr_job_titles_org_code_unique").on(t.organizationId, t.code),
  uniqueIndex("hr_job_titles_org_id_unique").on(t.organizationId, t.id),
]);

export const hrEmployees = pgTable("hr_employees", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  branchId: uuid("branch_id").notNull(),
  employeeNumber: varchar("employee_number", { length: 50 }).notNull(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  departmentId: uuid("department_id"),
  jobTitleId: uuid("job_title_id"),
  firstName: varchar("first_name", { length: 100 }).notNull(),
  lastName: varchar("last_name", { length: 100 }).notNull(),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 40 }),
  employmentType: varchar("employment_type", { length: 20 }).default("permanent").notNull(),
  employmentStatus: varchar("employment_status", { length: 20 }).default("active").notNull(),
  hireDate: date("hire_date", { mode: "string" }).notNull(),
  terminationDate: date("termination_date", { mode: "string" }),
  emergencyContactName: varchar("emergency_contact_name", { length: 180 }),
  emergencyContactPhone: varchar("emergency_contact_phone", { length: 40 }),
  notes: text("notes"),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.branchId], foreignColumns: [branches.organizationId, branches.id], name: "hr_employees_branch_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.departmentId], foreignColumns: [hrDepartments.organizationId, hrDepartments.id], name: "hr_employees_department_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.jobTitleId], foreignColumns: [hrJobTitles.organizationId, hrJobTitles.id], name: "hr_employees_job_title_fk" }).onDelete("restrict"),
  uniqueIndex("hr_employees_org_number_unique").on(t.organizationId, t.employeeNumber),
  uniqueIndex("hr_employees_org_id_unique").on(t.organizationId, t.id),
  check("hr_employees_type_check", sql`${t.employmentType} in ('permanent', 'contract', 'temporary', 'casual', 'intern')`),
  check("hr_employees_status_check", sql`${t.employmentStatus} in ('active', 'on_leave', 'suspended', 'terminated')`),
  index("hr_employees_org_branch_status_idx").on(t.organizationId, t.branchId, t.employmentStatus),
]);

export const hrEmploymentContracts = pgTable("hr_employment_contracts", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  employeeId: uuid("employee_id").notNull(),
  contractType: varchar("contract_type", { length: 20 }).notNull(),
  startDate: date("start_date", { mode: "string" }).notNull(),
  endDate: date("end_date", { mode: "string" }),
  basicSalary: numeric("basic_salary", { precision: 16, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  payFrequency: varchar("pay_frequency", { length: 15 }).default("monthly").notNull(),
  status: varchar("status", { length: 12 }).default("active").notNull(),
  notes: text("notes"),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.employeeId], foreignColumns: [hrEmployees.organizationId, hrEmployees.id], name: "hr_contracts_employee_fk" }).onDelete("restrict"),
  check("hr_contracts_salary_check", sql`${t.basicSalary} >= 0`),
  check("hr_contracts_type_check", sql`${t.contractType} in ('permanent', 'fixed_term', 'casual', 'internship')`),
  check("hr_contracts_frequency_check", sql`${t.payFrequency} in ('monthly', 'weekly', 'biweekly')`),
  check("hr_contracts_status_check", sql`${t.status} in ('active', 'expired', 'terminated')`),
  index("hr_contracts_employee_status_idx").on(t.organizationId, t.employeeId, t.status),
]);

export const hrPayComponents = pgTable("hr_pay_components", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  code: varchar("code", { length: 30 }).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  componentType: varchar("component_type", { length: 12 }).notNull(),
  isTaxable: boolean("is_taxable").default(false).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("hr_pay_components_org_code_unique").on(t.organizationId, t.code),
  uniqueIndex("hr_pay_components_org_id_unique").on(t.organizationId, t.id),
  check("hr_pay_components_type_check", sql`${t.componentType} in ('earning', 'deduction')`),
]);

export const hrEmployeePayComponents = pgTable("hr_employee_pay_components", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  employeeId: uuid("employee_id").notNull(),
  componentId: uuid("component_id").notNull(),
  amount: numeric("amount", { precision: 16, scale: 2 }).notNull(),
  effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
  effectiveTo: date("effective_to", { mode: "string" }),
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.employeeId], foreignColumns: [hrEmployees.organizationId, hrEmployees.id], name: "hr_employee_components_employee_fk" }).onDelete("cascade"),
  foreignKey({ columns: [t.organizationId, t.componentId], foreignColumns: [hrPayComponents.organizationId, hrPayComponents.id], name: "hr_employee_components_component_fk" }).onDelete("restrict"),
  check("hr_employee_components_amount_check", sql`${t.amount} >= 0`),
  index("hr_employee_components_effective_idx").on(t.organizationId, t.employeeId, t.isActive),
]);

export const hrShifts = pgTable("hr_shifts", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  branchId: uuid("branch_id").notNull(),
  code: varchar("code", { length: 30 }).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  startTime: time("start_time").notNull(),
  endTime: time("end_time").notNull(),
  breakMinutes: integer("break_minutes").default(0).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.branchId], foreignColumns: [branches.organizationId, branches.id], name: "hr_shifts_branch_fk" }).onDelete("restrict"),
  uniqueIndex("hr_shifts_org_branch_code_unique").on(t.organizationId, t.branchId, t.code),
  uniqueIndex("hr_shifts_org_id_unique").on(t.organizationId, t.id),
  check("hr_shifts_break_check", sql`${t.breakMinutes} >= 0 and ${t.breakMinutes} <= 600`),
]);

export const hrShiftAssignments = pgTable("hr_shift_assignments", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  branchId: uuid("branch_id").notNull(),
  employeeId: uuid("employee_id").notNull(),
  shiftId: uuid("shift_id").notNull(),
  workDate: date("work_date", { mode: "string" }).notNull(),
  assignedBy: uuid("assigned_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.branchId], foreignColumns: [branches.organizationId, branches.id], name: "hr_shift_assignments_branch_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.employeeId], foreignColumns: [hrEmployees.organizationId, hrEmployees.id], name: "hr_shift_assignments_employee_fk" }).onDelete("cascade"),
  foreignKey({ columns: [t.organizationId, t.shiftId], foreignColumns: [hrShifts.organizationId, hrShifts.id], name: "hr_shift_assignments_shift_fk" }).onDelete("restrict"),
  uniqueIndex("hr_shift_assignments_employee_date_unique").on(t.organizationId, t.employeeId, t.workDate),
]);

export const hrAttendance = pgTable("hr_attendance", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  branchId: uuid("branch_id").notNull(),
  employeeId: uuid("employee_id").notNull(),
  workDate: date("work_date", { mode: "string" }).notNull(),
  clockIn: timestamp("clock_in", { withTimezone: true, mode: "date" }),
  clockOut: timestamp("clock_out", { withTimezone: true, mode: "date" }),
  status: varchar("status", { length: 15 }).default("present").notNull(),
  notes: text("notes"),
  recordedBy: uuid("recorded_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.branchId], foreignColumns: [branches.organizationId, branches.id], name: "hr_attendance_branch_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.employeeId], foreignColumns: [hrEmployees.organizationId, hrEmployees.id], name: "hr_attendance_employee_fk" }).onDelete("cascade"),
  uniqueIndex("hr_attendance_employee_date_unique").on(t.organizationId, t.employeeId, t.workDate),
  check("hr_attendance_status_check", sql`${t.status} in ('present', 'late', 'absent', 'half_day', 'remote')`),
  check("hr_attendance_time_check", sql`${t.clockOut} is null or ${t.clockIn} is not null and ${t.clockOut} >= ${t.clockIn} `),
  index("hr_attendance_branch_date_idx").on(t.organizationId, t.branchId, t.workDate),
]);

export const hrLeaveTypes = pgTable("hr_leave_types", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  code: varchar("code", { length: 30 }).notNull(),
  name: varchar("name", { length: 100 }).notNull(),
  annualAllowance: numeric("annual_allowance", { precision: 7, scale: 2 }).default("0").notNull(),
  isPaid: boolean("is_paid").default(true).notNull(),
  requiresApproval: boolean("requires_approval").default(true).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("hr_leave_types_org_code_unique").on(t.organizationId, t.code),
  uniqueIndex("hr_leave_types_org_id_unique").on(t.organizationId, t.id),
  check("hr_leave_types_allowance_check", sql`${t.annualAllowance} >= 0`),
]);

export const hrLeaveBalances = pgTable("hr_leave_balances", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  employeeId: uuid("employee_id").notNull(),
  leaveTypeId: uuid("leave_type_id").notNull(),
  leaveYear: integer("leave_year").notNull(),
  allocatedDays: numeric("allocated_days", { precision: 7, scale: 2 }).notNull(),
  usedDays: numeric("used_days", { precision: 7, scale: 2 }).default("0").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.employeeId], foreignColumns: [hrEmployees.organizationId, hrEmployees.id], name: "hr_leave_balances_employee_fk" }).onDelete("cascade"),
  foreignKey({ columns: [t.organizationId, t.leaveTypeId], foreignColumns: [hrLeaveTypes.organizationId, hrLeaveTypes.id], name: "hr_leave_balances_type_fk" }).onDelete("restrict"),
  uniqueIndex("hr_leave_balances_employee_type_year_unique").on(t.organizationId, t.employeeId, t.leaveTypeId, t.leaveYear),
  check("hr_leave_balances_values_check", sql`${t.allocatedDays} >= 0 and ${t.usedDays} >= 0 and ${t.usedDays} <= ${t.allocatedDays} `),
]);

export const hrLeaveRequests = pgTable("hr_leave_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  employeeId: uuid("employee_id").notNull(),
  leaveTypeId: uuid("leave_type_id").notNull(),
  startDate: date("start_date", { mode: "string" }).notNull(),
  endDate: date("end_date", { mode: "string" }).notNull(),
  daysRequested: numeric("days_requested", { precision: 7, scale: 2 }).notNull(),
  reason: text("reason"),
  status: varchar("status", { length: 12 }).default("pending").notNull(),
  decisionReason: varchar("decision_reason", { length: 500 }),
  decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "restrict" }),
  decidedAt: timestamp("decided_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.employeeId], foreignColumns: [hrEmployees.organizationId, hrEmployees.id], name: "hr_leave_requests_employee_fk" }).onDelete("cascade"),
  foreignKey({ columns: [t.organizationId, t.leaveTypeId], foreignColumns: [hrLeaveTypes.organizationId, hrLeaveTypes.id], name: "hr_leave_requests_type_fk" }).onDelete("restrict"),
  check("hr_leave_requests_dates_check", sql`${t.endDate} >= ${t.startDate} and ${t.daysRequested} > 0`),
  check("hr_leave_requests_status_check", sql`${t.status} in ('pending', 'approved', 'rejected', 'cancelled')`),
  index("hr_leave_requests_org_status_idx").on(t.organizationId, t.status, t.startDate),
]);

export const hrPayrollRuns = pgTable("hr_payroll_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  branchId: uuid("branch_id").notNull(),
  runNumber: varchar("run_number", { length: 60 }).notNull(),
  periodStart: date("period_start", { mode: "string" }).notNull(),
  periodEnd: date("period_end", { mode: "string" }).notNull(),
  paymentDate: date("payment_date", { mode: "string" }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  status: varchar("status", { length: 12 }).default("draft").notNull(),
  employeeCount: integer("employee_count").default(0).notNull(),
  grossTotal: numeric("gross_total", { precision: 16, scale: 2 }).default("0").notNull(),
  deductionTotal: numeric("deduction_total", { precision: 16, scale: 2 }).default("0").notNull(),
  netTotal: numeric("net_total", { precision: 16, scale: 2 }).default("0").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "restrict" }),
  approvedAt: timestamp("approved_at", { withTimezone: true, mode: "date" }),
  paidBy: uuid("paid_by").references(() => users.id, { onDelete: "restrict" }),
  paidAt: timestamp("paid_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.branchId], foreignColumns: [branches.organizationId, branches.id], name: "hr_payroll_runs_branch_fk" }).onDelete("restrict"),
  uniqueIndex("hr_payroll_runs_org_number_unique").on(t.organizationId, t.runNumber),
  uniqueIndex("hr_payroll_runs_org_id_unique").on(t.organizationId, t.id),
  check("hr_payroll_runs_dates_check", sql`${t.periodEnd} >= ${t.periodStart} `),
  check("hr_payroll_runs_status_check", sql`${t.status} in ('draft', 'submitted', 'approved', 'paid', 'cancelled')`),
]);

export const hrPayrollRunLines = pgTable("hr_payroll_run_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  payrollRunId: uuid("payroll_run_id").notNull(),
  employeeId: uuid("employee_id").notNull(),
  employeeNumber: varchar("employee_number", { length: 50 }).notNull(),
  employeeName: varchar("employee_name", { length: 220 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  basicPay: numeric("basic_pay", { precision: 16, scale: 2 }).notNull(),
  earningsTotal: numeric("earnings_total", { precision: 16, scale: 2 }).notNull(),
  deductionsTotal: numeric("deductions_total", { precision: 16, scale: 2 }).notNull(),
  grossPay: numeric("gross_pay", { precision: 16, scale: 2 }).notNull(),
  netPay: numeric("net_pay", { precision: 16, scale: 2 }).notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.payrollRunId], foreignColumns: [hrPayrollRuns.organizationId, hrPayrollRuns.id], name: "hr_payroll_run_lines_run_fk" }).onDelete("cascade"),
  foreignKey({ columns: [t.organizationId, t.employeeId], foreignColumns: [hrEmployees.organizationId, hrEmployees.id], name: "hr_payroll_run_lines_employee_fk" }).onDelete("restrict"),
  uniqueIndex("hr_payroll_run_lines_employee_unique").on(t.organizationId, t.payrollRunId, t.employeeId),
  uniqueIndex("hr_payroll_run_lines_org_id_unique").on(t.organizationId, t.id),
  check("hr_payroll_run_lines_values_check", sql`${t.basicPay} >= 0 and ${t.earningsTotal} >= 0 and ${t.deductionsTotal} >= 0 and ${t.grossPay} >= 0 and ${t.netPay} >= 0`),
]);

export const hrPayrollLineComponents = pgTable("hr_payroll_line_components", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  payrollRunLineId: uuid("payroll_run_line_id").notNull(),
  componentId: uuid("component_id").notNull(),
  componentName: varchar("component_name", { length: 120 }).notNull(),
  componentType: varchar("component_type", { length: 12 }).notNull(),
  amount: numeric("amount", { precision: 16, scale: 2 }).notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.payrollRunLineId], foreignColumns: [hrPayrollRunLines.organizationId, hrPayrollRunLines.id], name: "hr_payroll_line_components_line_fk" }).onDelete("cascade"),
  foreignKey({ columns: [t.organizationId, t.componentId], foreignColumns: [hrPayComponents.organizationId, hrPayComponents.id], name: "hr_payroll_line_components_component_fk" }).onDelete("restrict"),
  check("hr_payroll_line_components_type_check", sql`${t.componentType} in ('earning', 'deduction')`),
  check("hr_payroll_line_components_amount_check", sql`${t.amount} >= 0`),
]);