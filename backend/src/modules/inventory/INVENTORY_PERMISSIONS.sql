-- Run once after applying the inventory schema migration.
-- Adds inventory permissions to existing organizations' system administrator roles.
-- New organizations receive these permissions through organization.service.ts.

WITH inventory_module AS (
  SELECT id FROM modules WHERE key = 'inventory' LIMIT 1
),
permission_seed(key, name, description) AS (
  VALUES
    ('inventory.products.read', 'View inventory products', 'View products and inventory catalogue.'),
    ('inventory.products.manage', 'Manage inventory products', 'Create and update inventory products.'),
    ('inventory.categories.manage', 'Manage inventory categories', 'Create and update inventory categories.'),
    ('inventory.units.manage', 'Manage inventory units', 'Create and update units of measure.'),
    ('inventory.stock.read', 'View branch stock', 'View stock balances and stock movement history.'),
    ('inventory.stock.adjust', 'Adjust branch stock', 'Record authorized stock increases and decreases.')
),
inserted_permissions AS (
  INSERT INTO permissions (module_id, key, name, description)
  SELECT inventory_module.id, permission_seed.key, permission_seed.name, permission_seed.description
  FROM inventory_module CROSS JOIN permission_seed
  ON CONFLICT (key) DO UPDATE
    SET module_id = EXCLUDED.module_id,
        name = EXCLUDED.name,
        description = EXCLUDED.description
  RETURNING id, key
)
INSERT INTO role_permissions (organization_id, role_id, permission_id)
SELECT r.organization_id, r.id, p.id
FROM roles r
CROSS JOIN inserted_permissions p
WHERE r.is_system = true
  AND r.name = 'Organization Administrator'
ON CONFLICT (role_id, permission_id) DO NOTHING;
