-- Run once after the HR migration. Adds HR permissions to existing organizations'
-- system Org Administrator roles. No user is granted permissions outside those roles.
BEGIN;

INSERT INTO permissions (module_id, key, name, description)
SELECT m.id, p.key, p.name, p.description
FROM modules m
CROSS JOIN (VALUES
 ('hr.departments.read','View HR departments','View organization departments.'),
 ('hr.departments.manage','Manage HR departments','Create and update departments.'),
 ('hr.employees.read','View employees','View employee records.'),
 ('hr.employees.manage','Manage employees','Create, update and manage employee records.'),
 ('hr.contracts.manage','Manage employment contracts','Create and manage employee contracts.'),
 ('hr.paycomponents.manage','Manage payroll components','Configure earnings and deductions.'),
 ('hr.attendance.read','View attendance','View attendance and time records.'),
 ('hr.attendance.manage','Manage attendance','Record and correct employee attendance.'),
 ('hr.shifts.manage','Manage shifts','Create shifts and assign employees.'),
 ('hr.leave.read','View leave','View leave requests and balances.'),
 ('hr.leave.manage','Manage leave','Create leave types and manage leave balances.'),
 ('hr.leave.approve','Approve leave','Approve or reject employee leave requests.'),
 ('hr.payroll.read','View payroll','View payroll runs and payslip details.'),
 ('hr.payroll.manage','Manage payroll','Create and process payroll runs.'),
 ('hr.payroll.approve','Approve payroll','Approve payroll runs.'),
 ('hr.payroll.pay','Mark payroll paid','Record payroll payment completion.'),
 ('hr.reports.read','View HR reports','View HR dashboards and reports.')
) AS p(key,name,description)
WHERE m.key = 'hr'
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (organization_id, role_id, permission_id)
SELECT r.organization_id, r.id, p.id
FROM roles r
JOIN permissions p ON p.key LIKE 'hr.%'
WHERE r.is_system = true AND lower(r.name) = 'organization administrator'
ON CONFLICT DO NOTHING;

COMMIT;
