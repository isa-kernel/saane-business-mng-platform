# SAANE Phase 9 — Human Resources

## Installation
Merge the `src` folder into `D:\FULLSTACK\saane-business-platform\backend`.

From the backend directory run:
```powershell
npm run db:generate
npm run db:migrate
```
Then execute `src/modules/hr/HR_PERMISSIONS.sql` once against the same PostgreSQL database.

The organization onboarding service now seeds HR permissions for new organizations. The SQL file adds those permissions to existing organizations' system Organization Administrator roles.

## Included
- Departments and job titles
- Employee records, branch assignment, employment status and contracts
- Configurable earning/deduction components and employee component assignments
- Shifts, shift assignments, attendance records and clock-in/clock-out
- Leave types, balances, requests, approval/rejection
- Payroll run generation, review, approval and payment status
- Payroll details/payslip data, dashboards, attendance/payroll reports
- Tenant isolation, branch access, permissions and audit logs

## Main API
All endpoints are under `/api/hr` and require authentication, organization context, and enabled HR module.

- `GET/POST /departments`
- `GET/POST /job-titles`
- `GET/POST /branches/:branchId/employees`
- `PATCH /employees/:employeeId`
- `GET/POST /employees/:employeeId/contracts`
- `GET/POST /pay-components`
- `POST /employees/:employeeId/pay-components`
- `GET/POST /branches/:branchId/shifts`
- `POST /branches/:branchId/shifts/assign`
- `GET/POST /branches/:branchId/attendance`
- `POST /branches/:branchId/attendance/clock-in`
- `POST /branches/:branchId/attendance/clock-out`
- `GET/POST /leave-types`
- `GET /employees/:employeeId/leave-balances`
- `PUT /leave-balances`
- `GET/POST /leave-requests`
- `POST /leave-requests/:requestId/decision`
- `GET /branches/:branchId/payroll`
- `POST /branches/:branchId/payroll`
- `GET /branches/:branchId/payroll/:runId`
- `POST /branches/:branchId/payroll/:runId/:action` (`submit`, `approve`, `pay`, `cancel`)
- `GET /branches/:branchId/dashboard`
- `GET /branches/:branchId/reports?from=YYYY-MM-DD&to=YYYY-MM-DD`

## Payroll policy and limitations
Payroll generation snapshots active employee contracts and configured fixed earning/deduction components. Contract basic salary is treated as a rate for its configured pay frequency: monthly rates are prorated by calendar days, weekly rates by 7-day periods, and biweekly rates by 14-day periods within the payroll date range. Configured component amounts are applied once per payroll run and are not automatically prorated. Components are configured amounts, not inferred statutory rates. Net pay cannot be negative. The payroll creator cannot approve their own run.

This batch does not calculate statutory taxes, pension, health contributions, overtime, pro-rata or unpaid leave deductions automatically. Configure statutory deductions as components only after the organization confirms the applicable rates and rules. Phase 10 connects approved/paid payroll to Finance journals; this batch does not create accounting entries or transfer funds.

## Notes
- Attendance is recorded by an authorized HR operator or through clock-in/out endpoints; this is not a biometric/time-clock integration.
- Leave balance usage is applied on approval when a balance exists. If a leave type has a positive annual allowance, a configured employee balance is required.
- Employee user accounts are optional; HR employee records do not automatically invite or create login accounts.
