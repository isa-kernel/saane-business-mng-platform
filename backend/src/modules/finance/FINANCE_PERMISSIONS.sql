-- Run once after deploying Finance to add permissions to existing organizations.
INSERT INTO permissions (module_id, key, name, description)
SELECT m.id, p.key, p.name, p.description
FROM modules m
CROSS JOIN (VALUES
  ('finance.accounts.read', 'View chart of accounts', 'View the organization chart of accounts.'),
  ('finance.accounts.manage', 'Manage chart of accounts', 'Create and update financial accounts.'),
  ('finance.periods.manage', 'Manage financial periods', 'Create and close financial periods.'),
  ('finance.journals.read', 'View journals', 'View journal entries and ledger details.'),
  ('finance.journals.manage', 'Manage journals', 'Create and post balanced journal entries.'),
  ('finance.bills.read', 'View supplier bills', 'View accounts payable and supplier bills.'),
  ('finance.bills.manage', 'Manage supplier bills', 'Create, issue and pay supplier bills.'),
  ('finance.invoices.read', 'View invoices', 'View customer invoices and receivables.'),
  ('finance.invoices.manage', 'Manage invoices', 'Create, issue and record customer invoice payments.'),
  ('finance.expenses.read', 'View expenses', 'View recorded organization expenses.'),
  ('finance.expenses.manage', 'Manage expenses', 'Record organization expenses.'),
  ('finance.banking.read', 'View bank accounts', 'View bank accounts and transactions.'),
  ('finance.banking.manage', 'Manage bank accounts', 'Manage bank accounts and record bank transactions.'),
  ('finance.reconciliation.manage', 'Reconcile bank transactions', 'Mark and manage bank statement reconciliation.'),
  ('finance.reports.read', 'View financial reports', 'View trial balance, general ledger and financial statements.'),
  ('finance.dashboard.read', 'View finance dashboard', 'View financial overview and outstanding balances.')
) AS p(key, name, description)
WHERE m.key = 'finance'
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (organization_id, role_id, permission_id)
SELECT r.organization_id, r.id, p.id
FROM roles r
JOIN permissions p ON p.key LIKE 'finance.%'
WHERE r.name = 'Organization Administrator' AND r.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;
