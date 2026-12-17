-- Run once after migrations. Grants reporting and reorder configuration to existing Organization Administrator roles.
INSERT INTO permissions (module_id, key, name, description)
SELECT m.id, p.key, p.name, p.description
FROM modules m
CROSS JOIN (VALUES
  ('inventory.reports.read', 'View inventory reports', 'View inventory dashboard, valuation and movement reports.')
) AS p(key, name, description)
WHERE m.key = 'inventory'
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (organization_id, role_id, permission_id)
SELECT r.organization_id, r.id, p.id
FROM roles r
JOIN permissions p ON p.key IN ('inventory.reports.read')
WHERE lower(r.name) = lower('Organization Administrator')
ON CONFLICT DO NOTHING;
