# SAANE Business Platform — Phase 7: CRM

This batch adds the CRM module to the existing Express 5 + TypeScript + Drizzle + PostgreSQL backend. It uses the existing organization context, branch access, module entitlement, permission middleware and centralized audit log. No dependencies are added.

## Files

- `src/db/schema/crm.ts` — CRM database schema.
- `src/db/schema/index.ts` — exports CRM schema.
- `src/modules/crm/*` — validation, services, controllers and routes.
- `src/modules/crm/CRM_PERMISSIONS.sql` — permissions for existing organizations.
- `src/modules/organizations/organization.service.ts` — adds CRM permissions to new organization onboarding.
- `src/app.ts` — mounts `/api/crm`.

## Installation

Merge the ZIP's `src` folder into:

`D:\FULLSTACK\saane-business-platform\backend`

From the backend directory run:

```powershell
npm run db:generate
npm run db:migrate
```

Then execute `src/modules/crm/CRM_PERMISSIONS.sql` once against the same PostgreSQL database.

No package installation is required.

## Enable and initialize CRM

CRM must be enabled for the organization in organization module settings. The module registry already includes `crm`.

Use the organization header on every request:

`X-Organization-Id: <organization UUID>`

Initialize the default sales pipeline once:

`POST /api/crm/setup`

No request body is required. This creates a default Sales Pipeline with New, Qualified, Proposal, Negotiation, Won and Lost stages. Repeating setup is safe and returns the existing default pipeline.

All branch-specific endpoints require a branch UUID in the URL and the caller must have access to that branch.

## API

### Setup, groups and pipelines

| Method | Endpoint | Permission |
|---|---|---|
| POST | `/api/crm/setup` | `crm.setup.manage` |
| GET | `/api/crm/groups` | `crm.groups.read` |
| POST | `/api/crm/groups` | `crm.groups.manage` |
| POST | `/api/crm/branches/:branchId/customers/:customerId/groups/:groupId` | `crm.groups.manage` |
| DELETE | `/api/crm/branches/:branchId/customers/:customerId/groups/:groupId` | `crm.groups.manage` |
| GET | `/api/crm/pipelines` | `crm.pipeline.read` |
| POST | `/api/crm/pipelines` | `crm.pipeline.manage` |
| POST | `/api/crm/pipelines/:pipelineId/stages` | `crm.pipeline.manage` |

### Customers and contacts

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/crm/branches/:branchId/customers` | `crm.customers.read` |
| POST | `/api/crm/branches/:branchId/customers` | `crm.customers.manage` |
| GET | `/api/crm/branches/:branchId/customers/:customerId` | `crm.customers.read` |
| PATCH | `/api/crm/branches/:branchId/customers/:customerId` | `crm.customers.manage` |
| GET | `/api/crm/branches/:branchId/customers/:customerId/contacts` | `crm.customers.read` |
| POST | `/api/crm/branches/:branchId/customers/:customerId/contacts` | `crm.customers.manage` |
| PATCH | `/api/crm/branches/:branchId/customers/:customerId/contacts/:contactId` | `crm.customers.manage` |

Customer search supports `q`, `status`, `assignedTo`, `page` and `limit`.

Create customer example:

```json
{
  "customerType": "business",
  "name": "Acme Supplies",
  "legalName": "Acme Supplies Limited",
  "email": "accounts@example.com",
  "phone": "+254700000000",
  "source": "referral",
  "notes": "Main business account"
}
```

### Leads

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/crm/branches/:branchId/leads` | `crm.leads.read` |
| POST | `/api/crm/branches/:branchId/leads` | `crm.leads.manage` |
| GET | `/api/crm/branches/:branchId/leads/:leadId` | `crm.leads.read` |
| PATCH | `/api/crm/branches/:branchId/leads/:leadId` | `crm.leads.manage` |
| POST | `/api/crm/branches/:branchId/leads/:leadId/convert` | `crm.leads.convert` |

Lead status can be `new`, `contacted`, `qualified` or `unqualified`. Conversion creates a CRM customer and marks the lead `converted`; converted leads cannot be edited or converted again.

Create lead example:

```json
{
  "companyName": "Acme Supplies",
  "contactName": "Jane Doe",
  "email": "jane@example.com",
  "phone": "+254700000000",
  "source": "website",
  "rating": "hot",
  "estimatedValue": 150000,
  "currency": "KES",
  "notes": "Interested in a multi-branch solution"
}
```

### Opportunities and pipeline stages

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/crm/branches/:branchId/opportunities` | `crm.opportunities.read` |
| POST | `/api/crm/branches/:branchId/opportunities` | `crm.opportunities.manage` |
| GET | `/api/crm/branches/:branchId/opportunities/:opportunityId` | `crm.opportunities.read` |
| PATCH | `/api/crm/branches/:branchId/opportunities/:opportunityId` | `crm.opportunities.manage` |

An opportunity must be linked to a customer or lead. Its stage must belong to the selected pipeline. Moving it to a stage marked Won or Lost closes it. A closed opportunity cannot be edited.

### Activities and tasks

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/crm/branches/:branchId/activities` | `crm.activities.read` |
| POST | `/api/crm/branches/:branchId/activities` | `crm.activities.manage` |
| GET | `/api/crm/branches/:branchId/tasks` | `crm.tasks.read` |
| POST | `/api/crm/branches/:branchId/tasks` | `crm.tasks.manage` |
| PATCH | `/api/crm/branches/:branchId/tasks/:taskId` | `crm.tasks.manage` |

Activities support `call`, `email`, `meeting`, `note` and `message`. Tasks support low, normal, high and urgent priorities, and open, in-progress, completed and cancelled statuses. Activities and tasks must be linked to a customer, lead or opportunity. Assignees must be active organization members and, for branch-restricted members, must have access to the selected branch.

### Quotations

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/crm/branches/:branchId/quotes` | `crm.quotes.read` |
| POST | `/api/crm/branches/:branchId/quotes` | `crm.quotes.manage` |
| GET | `/api/crm/branches/:branchId/quotes/:quoteId` | `crm.quotes.read` |
| PATCH | `/api/crm/branches/:branchId/quotes/:quoteId/status` | `crm.quotes.manage` |

Quote statuses follow controlled transitions: draft → sent → accepted/rejected, or cancelled from draft/sent. Expired draft quotes cannot be sent. Quote line totals and quote totals are calculated by the backend.

Create quote example:

```json
{
  "customerId": "CUSTOMER_UUID",
  "issueDate": "2026-12-18",
  "expiryDate": "2027-01-17",
  "currency": "KES",
  "discountTotal": 0,
  "notes": "Quotation valid until the expiry date.",
  "lines": [
    {
      "description": "Business software setup",
      "quantity": 1,
      "unitPrice": 85000,
      "discountAmount": 0,
      "taxAmount": 0
    }
  ]
}
```

### Dashboard and reports

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/crm/branches/:branchId/dashboard` | `crm.dashboard.read` |
| GET | `/api/crm/branches/:branchId/reports` | `crm.reports.read` |

The dashboard includes active customers, active leads, open and won opportunities/value, open and overdue tasks, and quotations awaiting response. Reports group lead, opportunity-stage, task and quote status metrics.

## Security and ownership boundaries

- Every CRM record is organization-scoped; branch records are also branch-scoped.
- Branch endpoints enforce existing branch membership restrictions.
- Module entitlement and permissions are checked before handlers run.
- CRM writes create centralized audit records.
- CRM customers are CRM-owned records. POS and Finance customer fields are not silently rewritten or duplicated in this batch; cross-module customer linking and automatic POS/Finance workflows belong to the later integration phase.
- Quote creation/status changes do not send email or create Finance invoices.
- Bank/payment collection and accounting remain owned by Finance.

## Notes

- No new npm dependencies.
- Run the TypeScript build after applying the batch.
- CRM module activation is separate from database migration and must be enabled for the organization.
