-- Run once after the Drizzle migration. Adds transfer permissions to the global catalogue
-- and grants them to existing Organization Administrator roles only.
INSERT INTO permissions (module_id, key, name, description)
SELECT m.id, p.key, p.name, p.description
FROM modules m
CROSS JOIN (VALUES
  ('inventory.transfers.read', 'View stock transfers', 'View inter-branch stock transfers.'),
  ('inventory.transfers.manage', 'Manage stock transfers', 'Create, submit and cancel stock transfers.'),
  ('inventory.transfers.approve', 'Approve stock transfers', 'Approve submitted stock transfers.'),
  ('inventory.transfers.dispatch', 'Dispatch stock transfers', 'Dispatch approved stock transfers.'),
  ('inventory.transfers.receive', 'Receive stock transfers', 'Receive stock at destination branches.')
) AS p(key, name, description)
WHERE m.key = 'inventory'
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (organization_id, role_id, permission_id)
SELECT r.organization_id, r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'Organization Administrator'
  AND r.is_system = true
  AND p.key IN (
    'inventory.transfers.read',
    'inventory.transfers.manage',
    'inventory.transfers.approve',
    'inventory.transfers.dispatch',
    'inventory.transfers.receive'
  )
ON CONFLICT (role_id, permission_id) DO NOTHING;
