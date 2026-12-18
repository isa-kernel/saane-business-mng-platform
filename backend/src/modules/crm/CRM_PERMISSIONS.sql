BEGIN;

INSERT INTO permissions (module_id, key, name, description)
SELECT m.id, p.key, p.name, p.description
FROM modules m
CROSS JOIN (VALUES
  ('crm.setup.manage', 'Initialize CRM', 'Create the default CRM pipeline and stages.'),
  ('crm.customers.read', 'View CRM customers', 'View customer records and contact history.'),
  ('crm.customers.manage', 'Manage CRM customers', 'Create and update customers and contacts.'),
  ('crm.groups.read', 'View customer groups', 'View customer segments and groups.'),
  ('crm.groups.manage', 'Manage customer groups', 'Create groups and assign customers to groups.'),
  ('crm.leads.read', 'View CRM leads', 'View and filter leads.'),
  ('crm.leads.manage', 'Manage CRM leads', 'Create and update leads.'),
  ('crm.leads.convert', 'Convert CRM leads', 'Convert qualified leads into customer records.'),
  ('crm.pipeline.read', 'View sales pipelines', 'View opportunity pipelines and stages.'),
  ('crm.pipeline.manage', 'Manage sales pipelines', 'Create pipelines and configure stages.'),
  ('crm.opportunities.read', 'View opportunities', 'View sales opportunities.'),
  ('crm.opportunities.manage', 'Manage opportunities', 'Create, update and close sales opportunities.'),
  ('crm.activities.read', 'View CRM activities', 'View customer interactions and activity history.'),
  ('crm.activities.manage', 'Manage CRM activities', 'Record calls, emails, meetings and notes.'),
  ('crm.tasks.read', 'View CRM tasks', 'View CRM tasks and follow-ups.'),
  ('crm.tasks.manage', 'Manage CRM tasks', 'Create, assign and update CRM tasks.'),
  ('crm.quotes.read', 'View CRM quotations', 'View customer quotations.'),
  ('crm.quotes.manage', 'Manage CRM quotations', 'Create and update customer quotations.'),
  ('crm.dashboard.read', 'View CRM dashboard', 'View CRM operational metrics.'),
  ('crm.reports.read', 'View CRM reports', 'View lead, pipeline, task and quotation reports.')
) AS p(key, name, description)
WHERE m.key = 'crm'
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (organization_id, role_id, permission_id)
SELECT r.organization_id, r.id, p.id
FROM roles r
JOIN permissions p ON p.key LIKE 'crm.%'
WHERE r.is_system = true AND r.name = 'Organization Administrator'
ON CONFLICT (role_id, permission_id) DO NOTHING;

COMMIT;
