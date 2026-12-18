BEGIN;
INSERT INTO permissions (module_id,key,name,description)
SELECT m.id,p.key,p.name,p.description FROM modules m CROSS JOIN (VALUES
 ('procurement.requisitions.read','View purchase requisitions','View branch purchase requests.'),
 ('procurement.requisitions.manage','Manage purchase requisitions','Create, submit and cancel purchase requests.'),
 ('procurement.requisitions.approve','Approve purchase requisitions','Approve or reject purchase requests.'),
 ('procurement.suppliers.read','View suppliers','View supplier records.'),
 ('procurement.suppliers.manage','Manage suppliers','Create and update suppliers.'),
 ('procurement.orders.read','View purchase orders','View purchase orders and their status.'),
 ('procurement.orders.manage','Manage purchase orders','Create and submit purchase orders.'),
 ('procurement.orders.approve','Approve purchase orders','Approve, reject, issue and cancel purchase orders.'),
 ('procurement.receipts.read','View goods receipts','View goods received against purchase orders.'),
 ('procurement.receipts.manage','Receive goods','Record partial and complete goods receipts.'),
 ('procurement.returns.manage','Manage supplier returns','Create and submit supplier returns.'),
 ('procurement.returns.approve','Approve supplier returns','Approve, reject and complete supplier returns.'),
 ('procurement.dashboard.read','View procurement dashboard','View procurement operational metrics.')
) AS p(key,name,description) WHERE m.key='procurement'
ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions (organization_id,role_id,permission_id)
SELECT r.organization_id,r.id,p.id FROM roles r JOIN permissions p ON p.key LIKE 'procurement.%'
WHERE r.is_system=true AND r.name='Organization Administrator'
ON CONFLICT (role_id,permission_id) DO NOTHING;
COMMIT;
