BEGIN;

INSERT INTO permissions (module_id, key, name, description)
SELECT m.id, p.key, p.name, p.description
FROM modules m
CROSS JOIN (VALUES
  ('pos.sessions.read', 'View POS register sessions', 'View cashier register sessions.'),
  ('pos.sessions.manage', 'Manage POS register sessions', 'Open and close cashier register sessions.'),
  ('pos.sales.create', 'Create POS sales', 'Search products and complete POS checkouts.'),
  ('pos.sales.read', 'View POS sales', 'View sales history and receipts.'),
  ('pos.sales.void', 'Void POS sales', 'Void eligible cash-only sales.'),
  ('pos.cash.manage', 'Manage POS cash movements', 'Record register cash-in and cash-out movements.'),
  ('pos.returns.manage', 'Process POS returns', 'Process partial and full sale returns.'),
  ('pos.returns.read', 'View POS returns', 'View return and refund history.'),
  ('pos.returns.approve', 'Approve POS returns', 'Approve or reject pending POS return requests.'),
  ('pos.receipts.read', 'View POS receipts', 'View complete printable receipt data.'),
  ('pos.receipts.manage', 'Manage POS receipt settings', 'Configure branch receipt branding and details.'),
  ('pos.reports.read', 'View POS reports', 'View sales and cashier reports.'),
  ('pos.reconciliation.read', 'View payment reconciliation', 'View POS payment and refund totals by method.')
) AS p(key, name, description)
WHERE m.key = 'pos'
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (organization_id, role_id, permission_id)
SELECT r.organization_id, r.id, p.id
FROM roles r
JOIN permissions p ON p.key LIKE 'pos.%'
WHERE r.is_system = true AND r.name = 'Organization Administrator'
ON CONFLICT (role_id, permission_id) DO NOTHING;

COMMIT;
