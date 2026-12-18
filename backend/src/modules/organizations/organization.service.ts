import { and, eq, inArray } from "drizzle-orm";

import { db } from "../../db/client";
import {
  auditLogs,
  branches,
  membershipRoles,
  modules,
  organizationMemberships,
  organizationModules,
  organizations,
  permissions,
  rolePermissions,
  roles,
} from "../../db/schema";
import type { CreateOrganizationInput } from "./organization.schemas";

export class OrganizationServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string
  ) {
    super(message);
    this.name = "OrganizationServiceError";
  }
}

export interface OrganizationRequestContext {
  ipAddress: string | null;
  userAgent: string | null;
}

const INITIAL_PERMISSIONS = [
  { key: "organizations.read", name: "View organization", description: "View organization details and settings." },
  { key: "organizations.update", name: "Update organization", description: "Update organization details and settings." },
  { key: "branches.read", name: "View branches", description: "View organization branches." },
  { key: "branches.manage", name: "Manage branches", description: "Create and manage organization branches." },
  { key: "members.read", name: "View members", description: "View organization members." },
  { key: "members.manage", name: "Manage members", description: "Invite and manage organization members." },
  { key: "roles.read", name: "View roles", description: "View organization roles and permissions." },
  { key: "roles.manage", name: "Manage roles", description: "Create and manage organization roles." },
  { key: "modules.read", name: "View modules", description: "View enabled organization modules." },
  { key: "modules.manage", name: "Manage modules", description: "Activate and deactivate organization modules." },
  { key: "audit.read", name: "View audit log", description: "View organization audit history." },
  { key: "inventory.products.read", name: "View inventory products", description: "View products and inventory catalogue." },
  { key: "inventory.products.manage", name: "Manage inventory products", description: "Create and update inventory products." },
  { key: "inventory.categories.manage", name: "Manage inventory categories", description: "Create and update inventory categories." },
  { key: "inventory.units.manage", name: "Manage inventory units", description: "Create and update units of measure." },
  { key: "inventory.stock.read", name: "View branch stock", description: "View stock balances and stock movement history." },
  { key: "inventory.stock.adjust", name: "Adjust branch stock", description: "Record authorized stock increases and decreases." },
  { key: "inventory.transfers.read", name: "View stock transfers", description: "View inter-branch stock transfers." },
  { key: "inventory.transfers.manage", name: "Manage stock transfers", description: "Create, submit and cancel stock transfers." },
  { key: "inventory.transfers.approve", name: "Approve stock transfers", description: "Approve submitted stock transfers." },
  { key: "inventory.transfers.dispatch", name: "Dispatch stock transfers", description: "Dispatch approved stock transfers." },
  { key: "inventory.transfers.receive", name: "Receive stock transfers", description: "Receive stock at destination branches." },
  { key: "inventory.reports.read", name: "View inventory reports", description: "View inventory dashboard, valuation and movement reports." },
  { key: "pos.sessions.read", name: "View POS register sessions", description: "View cashier register sessions." },
  { key: "pos.sessions.manage", name: "Manage POS register sessions", description: "Open and close cashier register sessions." },
  { key: "pos.sales.create", name: "Create POS sales", description: "Search products and complete POS checkouts." },
  { key: "pos.sales.read", name: "View POS sales", description: "View sales history and receipts." },
  { key: "pos.sales.void", name: "Void POS sales", description: "Void eligible cash-only sales." },
  { key: "pos.cash.manage", name: "Manage POS cash movements", description: "Record register cash-in and cash-out movements." },
  { key: "pos.returns.manage", name: "Process POS returns", description: "Process partial and full sale returns." },
  { key: "pos.returns.approve", name: "Approve POS returns", description: "Approve or reject pending POS return requests." },
  { key: "pos.returns.read", name: "View POS returns", description: "View return and refund history." },
  { key: "pos.receipts.read", name: "View POS receipts", description: "View complete printable receipt data." },
  { key: "pos.receipts.manage", name: "Manage POS receipt settings", description: "Configure branch receipt branding and details." },
  { key: "pos.reports.read", name: "View POS reports", description: "View sales and cashier reports." },
  { key: "pos.reconciliation.read", name: "View payment reconciliation", description: "View POS payment and refund totals by method." },
  { key: "finance.accounts.read", name: "View chart of accounts", description: "View the organization chart of accounts." },
  { key: "finance.accounts.manage", name: "Manage chart of accounts", description: "Create and update financial accounts." },
  { key: "finance.periods.manage", name: "Manage financial periods", description: "Create and close financial periods." },
  { key: "finance.journals.read", name: "View journals", description: "View journal entries and ledger details." },
  { key: "finance.journals.manage", name: "Manage journals", description: "Create and post balanced journal entries." },
  { key: "finance.bills.read", name: "View supplier bills", description: "View accounts payable and supplier bills." },
  { key: "finance.bills.manage", name: "Manage supplier bills", description: "Create, issue and pay supplier bills." },
  { key: "finance.invoices.read", name: "View invoices", description: "View customer invoices and receivables." },
  { key: "finance.invoices.manage", name: "Manage invoices", description: "Create, issue and record customer invoice payments." },
  { key: "finance.expenses.read", name: "View expenses", description: "View recorded organization expenses." },
  { key: "finance.expenses.manage", name: "Manage expenses", description: "Record organization expenses." },
  { key: "finance.banking.read", name: "View bank accounts", description: "View bank accounts and transactions." },
  { key: "finance.banking.manage", name: "Manage bank accounts", description: "Manage bank accounts and record bank transactions." },
  { key: "finance.reconciliation.manage", name: "Reconcile bank transactions", description: "Mark and manage bank statement reconciliation." },
  { key: "finance.reports.read", name: "View financial reports", description: "View trial balance, general ledger and financial statements." },
  { key: "finance.dashboard.read", name: "View finance dashboard", description: "View financial overview and outstanding balances." },
  { key: "crm.setup.manage", name: "Initialize CRM", description: "Create the default CRM pipeline and stages." },
  { key: "crm.customers.read", name: "View CRM customers", description: "View customer records and contact history." },
  { key: "crm.customers.manage", name: "Manage CRM customers", description: "Create and update customers and contacts." },
  { key: "crm.groups.read", name: "View customer groups", description: "View customer segments and groups." },
  { key: "crm.groups.manage", name: "Manage customer groups", description: "Create groups and assign customers to groups." },
  { key: "crm.leads.read", name: "View CRM leads", description: "View and filter leads." },
  { key: "crm.leads.manage", name: "Manage CRM leads", description: "Create and update leads." },
  { key: "crm.leads.convert", name: "Convert CRM leads", description: "Convert qualified leads into customer records." },
  { key: "crm.pipeline.read", name: "View sales pipelines", description: "View opportunity pipelines and stages." },
  { key: "crm.pipeline.manage", name: "Manage sales pipelines", description: "Create pipelines and configure stages." },
  { key: "crm.opportunities.read", name: "View opportunities", description: "View sales opportunities." },
  { key: "crm.opportunities.manage", name: "Manage opportunities", description: "Create, update and close sales opportunities." },
  { key: "crm.activities.read", name: "View CRM activities", description: "View customer interactions and activity history." },
  { key: "crm.activities.manage", name: "Manage CRM activities", description: "Record calls, emails, meetings and notes." },
  { key: "crm.tasks.read", name: "View CRM tasks", description: "View CRM tasks and follow-ups." },
  { key: "crm.tasks.manage", name: "Manage CRM tasks", description: "Create, assign and update CRM tasks." },
  { key: "crm.quotes.read", name: "View CRM quotations", description: "View customer quotations." },
  { key: "crm.quotes.manage", name: "Manage CRM quotations", description: "Create and update customer quotations." },
  { key: "crm.dashboard.read", name: "View CRM dashboard", description: "View CRM operational metrics." },
  { key: "crm.reports.read", name: "View CRM reports", description: "View lead, pipeline, task and quotation reports." },

  { key: "procurement.requisitions.read", name: "View purchase requisitions", description: "View branch purchase requests." },
  { key: "procurement.requisitions.manage", name: "Manage purchase requisitions", description: "Create, submit and cancel purchase requests." },
  { key: "procurement.requisitions.approve", name: "Approve purchase requisitions", description: "Approve or reject purchase requests." },
  { key: "procurement.suppliers.read", name: "View suppliers", description: "View supplier records." },
  { key: "procurement.suppliers.manage", name: "Manage suppliers", description: "Create and update suppliers." },
  { key: "procurement.orders.read", name: "View purchase orders", description: "View purchase orders and their status." },
  { key: "procurement.orders.manage", name: "Manage purchase orders", description: "Create and submit purchase orders." },
  { key: "procurement.orders.approve", name: "Approve purchase orders", description: "Approve, reject, issue and cancel purchase orders." },
  { key: "procurement.receipts.read", name: "View goods receipts", description: "View goods received against purchase orders." },
  { key: "procurement.receipts.manage", name: "Receive goods", description: "Record partial and complete goods receipts." },
  { key: "procurement.returns.manage", name: "Manage supplier returns", description: "Create and submit supplier returns." },
  { key: "procurement.returns.approve", name: "Approve supplier returns", description: "Approve, reject and complete supplier returns." },
  { key: "procurement.dashboard.read", name: "View procurement dashboard", description: "View procurement operational metrics." },


  { key: "hr.departments.read", name: "View HR departments", description: "View organization departments." },
  { key: "hr.departments.manage", name: "Manage HR departments", description: "Create and update departments." },
  { key: "hr.employees.read", name: "View employees", description: "View employee records." },
  { key: "hr.employees.manage", name: "Manage employees", description: "Create, update and manage employee records." },
  { key: "hr.contracts.manage", name: "Manage employment contracts", description: "Create and manage employee contracts." },
  { key: "hr.paycomponents.manage", name: "Manage payroll components", description: "Configure earnings and deductions." },
  { key: "hr.attendance.read", name: "View attendance", description: "View attendance and time records." },
  { key: "hr.attendance.manage", name: "Manage attendance", description: "Record and correct employee attendance." },
  { key: "hr.shifts.manage", name: "Manage shifts", description: "Create shifts and assign employees." },
  { key: "hr.leave.read", name: "View leave", description: "View leave requests and balances." },
  { key: "hr.leave.manage", name: "Manage leave", description: "Create leave types and manage leave balances." },
  { key: "hr.leave.approve", name: "Approve leave", description: "Approve or reject employee leave requests." },
  { key: "hr.payroll.read", name: "View payroll", description: "View payroll runs and payslip details." },
  { key: "hr.payroll.manage", name: "Manage payroll", description: "Create and process payroll runs." },
  { key: "hr.payroll.approve", name: "Approve payroll", description: "Approve payroll runs." },
  { key: "hr.payroll.pay", name: "Mark payroll paid", description: "Record payroll payment completion." },
  { key: "hr.reports.read", name: "View HR reports", description: "View HR dashboards and reports." },
] as const;

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/g, "") || "organization";
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

export async function createOrganization(
  userId: string,
  input: CreateOrganizationInput,
  context: OrganizationRequestContext
) {
  try {
    return await db.transaction(async (tx) => {
      const availableModules = await tx
        .select()
        .from(modules)
        .where(eq(modules.isAvailable, true));

      const availableKeys = new Set(availableModules.map((module) => module.key));
      const invalidModules = input.modules.filter((key) => !availableKeys.has(key));

      if (invalidModules.length > 0) {
        throw new OrganizationServiceError(
          `These modules are currently unavailable: ${invalidModules.join(", ")}.`,
          400,
          "MODULE_UNAVAILABLE"
        );
      }

      const now = new Date();
      const slugBase = slugify(input.slug?.trim() || input.name);
      let slug = slugBase;
      let slugSuffix = 2;

      while (true) {
        const [existingSlug] = await tx
          .select({ id: organizations.id })
          .from(organizations)
          .where(eq(organizations.slug, slug))
          .limit(1);

        if (!existingSlug) break;

        const suffixText = `-${slugSuffix}`;
        slug = `${slugBase.slice(0, 100 - suffixText.length)}${suffixText}`;
        slugSuffix += 1;
      }

      const [organization] = await tx
        .insert(organizations)
        .values({
          name: input.name,
          legalName: input.legalName || null,
          slug,
          email: input.email || null,
          phone: input.phone || null,
          website: input.website || null,
          countryCode: input.countryCode.toUpperCase(),
          defaultCurrency: input.defaultCurrency.toUpperCase(),
          timezone: input.timezone || "UTC",
          status: "active",
        })
        .returning();

      const [headquarters] = await tx
        .insert(branches)
        .values({
          organizationId: organization.id,
          code: input.headquarters.code.toUpperCase(),
          name: input.headquarters.name,
          email: input.headquarters.email || input.email || null,
          phone: input.headquarters.phone || input.phone || null,
          address: input.headquarters.address || null,
          isHeadquarters: true,
          status: "active",
        })
        .returning();

      const [membership] = await tx
        .insert(organizationMemberships)
        .values({
          organizationId: organization.id,
          userId,
          status: "active",
          accessScope: "organization",
          joinedAt: now,
        })
        .returning();

      const [administratorRole] = await tx
        .insert(roles)
        .values({
          organizationId: organization.id,
          name: "Organization Administrator",
          description: "Full administrative access to this organization.",
          isSystem: true,
          isActive: true,
        })
        .returning();

      const inventoryModule = availableModules.find((module) => module.key === "inventory");
      const posModule = availableModules.find((module) => module.key === "pos");
      const financeModule = availableModules.find((module) => module.key === "finance");
      const crmModule = availableModules.find((module) => module.key === "crm");
      const procurementModule = availableModules.find((module) => module.key === "procurement");
      const hrModule = availableModules.find((module) => module.key === "hr");

      await tx
        .insert(permissions)
        .values(INITIAL_PERMISSIONS.map((permission) => ({
          moduleId: permission.key.startsWith("inventory.")
            ? inventoryModule?.id ?? null
            : permission.key.startsWith("pos.")
              ? posModule?.id ?? null
              : permission.key.startsWith("finance.")
                ? financeModule?.id ?? null
                : permission.key.startsWith("crm.")
                  ? crmModule?.id ?? null
                  : permission.key.startsWith("procurement.")
                    ? procurementModule?.id ?? null
                    : permission.key.startsWith("hr.")
                      ? hrModule?.id ?? null
                      : null,
          ...permission,
        })))
        .onConflictDoNothing({ target: permissions.key });

      const permissionRows = await tx
        .select({ id: permissions.id })
        .from(permissions)
        .where(inArray(permissions.key, INITIAL_PERMISSIONS.map((permission) => permission.key)));

      if (permissionRows.length !== INITIAL_PERMISSIONS.length) {
        throw new Error("The initial organization permission catalogue could not be loaded.");
      }

      await tx.insert(rolePermissions).values(
        permissionRows.map((permission) => ({
          organizationId: organization.id,
          roleId: administratorRole.id,
          permissionId: permission.id,
        }))
      );

      const allModules = await tx.select().from(modules);
      const selectedModules = new Set<string>(input.modules);

      if (allModules.length > 0) {
        await tx.insert(organizationModules).values(
          allModules.map((module) => {
            const enabled = module.isAvailable && selectedModules.has(module.key);
            return {
              organizationId: organization.id,
              moduleId: module.id,
              status: enabled ? "enabled" as const : "disabled" as const,
              activatedAt: enabled ? now : null,
              activatedBy: enabled ? userId : null,
              deactivatedAt: null,
              deactivatedBy: null,
            };
          })
        );
      }

      await tx.insert(membershipRoles).values({
        organizationId: organization.id,
        membershipId: membership.id,
        roleId: administratorRole.id,
        branchId: null,
        assignedBy: userId,
      });

      await tx.insert(auditLogs).values({
        organizationId: organization.id,
        userId,
        action: "organization.created",
        entityType: "organization",
        entityId: organization.id,
        newValues: {
          name: organization.name,
          slug: organization.slug,
          headquartersBranchId: headquarters.id,
          enabledModules: input.modules,
        },
        metadata: { source: "organization_onboarding" },
        outcome: "success",
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });

      return {
        organization,
        headquarters,
        membership,
        role: administratorRole,
        enabledModules: input.modules,
      };
    });
  } catch (error) {
    if (error instanceof OrganizationServiceError) throw error;

    if (isUniqueViolation(error)) {
      throw new OrganizationServiceError(
        "An organization with one of these details already exists. Please review the organization name, slug and headquarters code.",
        409,
        "ORGANIZATION_CONFLICT"
      );
    }

    throw error;
  }
}

export async function listUserOrganizations(userId: string) {
  return db
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
      countryCode: organizations.countryCode,
      defaultCurrency: organizations.defaultCurrency,
      organizationStatus: organizations.status,
      membershipId: organizationMemberships.id,
      membershipStatus: organizationMemberships.status,
      accessScope: organizationMemberships.accessScope,
    })
    .from(organizationMemberships)
    .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
    .where(
      and(
        eq(organizationMemberships.userId, userId),
        eq(organizationMemberships.status, "active"),
        eq(organizations.status, "active")
      )
    );
}

export async function getUserOrganization(
  userId: string,
  organizationId: string
) {
  const [result] = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
      countryCode: organizations.countryCode,
      defaultCurrency: organizations.defaultCurrency,
      timezone: organizations.timezone,
      membershipId: organizationMemberships.id,
      accessScope: organizationMemberships.accessScope,
    })
    .from(organizationMemberships)
    .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
    .where(
      and(
        eq(organizationMemberships.userId, userId),
        eq(organizationMemberships.organizationId, organizationId),
        eq(organizationMemberships.status, "active"),
        eq(organizations.status, "active")
      )
    )
    .limit(1);

  if (!result) {
    throw new OrganizationServiceError(
      "You do not have active access to this organization.",
      403,
      "ORGANIZATION_ACCESS_DENIED"
    );
  }

  return result;
}

export async function getCurrentOrganizationContext(
  userId: string,
  organizationId: string
) {
  const organization = await getUserOrganization(userId, organizationId);
  const [headquarters] = await db
    .select({ id: branches.id, code: branches.code, name: branches.name })
    .from(branches)
    .where(
      and(
        eq(branches.organizationId, organizationId),
        eq(branches.isHeadquarters, true),
        eq(branches.status, "active")
      )
    )
    .limit(1);

  const enabledModules = await db
    .select({ key: modules.key, name: modules.name })
    .from(organizationModules)
    .innerJoin(modules, eq(organizationModules.moduleId, modules.id))
    .where(
      and(
        eq(organizationModules.organizationId, organizationId),
        eq(organizationModules.status, "enabled"),
        eq(modules.isAvailable, true)
      )
    );

  return { ...organization, headquarters: headquarters ?? null, enabledModules };
}

export async function validateOrganizationMembership(
  userId: string,
  organizationId: string
) {
  return getUserOrganization(userId, organizationId);
}
