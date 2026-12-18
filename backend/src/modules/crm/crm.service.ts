import { and, asc, desc, eq, gte, lte, ilike, or, sql, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "../../db/client";
import {
  auditLogs, branches, modules, organizationModules, organizationMemberships, membershipBranches,
  financeInvoices, financeInvoiceLines, financeAccounts,
  crmCustomers, crmContacts, crmCustomerGroups, crmCustomerGroupMembers,
  crmLeads, crmPipelines, crmPipelineStages, crmOpportunities,
  crmActivities, crmTasks, crmQuotes, crmQuoteLines,
} from "../../db/schema";

export class CrmError extends Error {
  constructor(message: string, public readonly statusCode: number, public readonly code: string) {
    super(message); this.name = "CrmError";
  }
}
export interface CrmContext {
  organizationId: string; userId: string; defaultCurrency: string;
  ipAddress: string | null; userAgent: string | null;
}
const money = (n: number) => Number(n.toFixed(2));
const num = (n: string | number | null | undefined) => Number(n ?? 0);
const docNumber = (prefix: string, id: string) => `${prefix}-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${id.slice(0, 8).toUpperCase()}`;

async function audit(tx: any, c: CrmContext, action: string, entityType: string, entityId: string, values: unknown, branchId?: string) {
  const [module] = await tx.select({ id: modules.id }).from(modules).where(eq(modules.key, "crm")).limit(1);
  await tx.insert(auditLogs).values({
    organizationId: c.organizationId, userId: c.userId, branchId: branchId ?? null, moduleId: module?.id ?? null,
    action, entityType, entityId, newValues: values as object, metadata: { source: "crm" }, outcome: "success",
    ipAddress: c.ipAddress, userAgent: c.userAgent,
  });
}
async function validateBranch(tx: any, orgId: string, branchId: string) {
  const [b] = await tx.select({ id: branches.id }).from(branches).where(and(eq(branches.id, branchId), eq(branches.organizationId, orgId), eq(branches.status, "active"))).limit(1);
  if (!b) throw new CrmError("Active branch not found in this organization.", 404, "BRANCH_NOT_FOUND");
}
async function validateAssignee(tx: any, orgId: string, userId?: string | null, branchId?: string) {
  if (!userId) return;
  const [m] = await tx.select({ id: organizationMemberships.id, accessScope: organizationMemberships.accessScope }).from(organizationMemberships)
    .where(and(eq(organizationMemberships.organizationId, orgId), eq(organizationMemberships.userId, userId), eq(organizationMemberships.status, "active"))).limit(1);
  if (!m) throw new CrmError("The assigned user is not an active member of this organization.", 400, "INVALID_ASSIGNEE");
  if (branchId && m.accessScope === "assigned_branches") {
    const [assignment] = await tx.select({ branchId: membershipBranches.branchId }).from(membershipBranches)
      .where(and(eq(membershipBranches.organizationId, orgId), eq(membershipBranches.membershipId, m.id), eq(membershipBranches.branchId, branchId))).limit(1);
    if (!assignment) throw new CrmError("The assigned user does not have access to this branch.", 400, "ASSIGNEE_BRANCH_ACCESS_DENIED");
  }
}
async function customerExists(tx: any, orgId: string, branchId: string, customerId: string) {
  const [r] = await tx.select({ id: crmCustomers.id }).from(crmCustomers).where(and(eq(crmCustomers.id, customerId), eq(crmCustomers.organizationId, orgId), eq(crmCustomers.branchId, branchId))).limit(1);
  if (!r) throw new CrmError("Customer not found in this branch.", 404, "CUSTOMER_NOT_FOUND");
}
async function leadExists(tx: any, orgId: string, branchId: string, leadId: string) {
  const [r] = await tx.select({ id: crmLeads.id }).from(crmLeads).where(and(eq(crmLeads.id, leadId), eq(crmLeads.organizationId, orgId), eq(crmLeads.branchId, branchId))).limit(1);
  if (!r) throw new CrmError("Lead not found in this branch.", 404, "LEAD_NOT_FOUND");
}
function whereText(q: string | undefined, fields: any[]) {
  if (!q) return undefined;
  return or(...fields.map(f => ilike(f, `%${q}%`)));
}

export async function setupCrm(c: CrmContext) {
  return db.transaction(async tx => {
    const [existing] = await tx.select().from(crmPipelines).where(and(eq(crmPipelines.organizationId, c.organizationId), eq(crmPipelines.isDefault, true))).limit(1);
    if (existing) return { pipeline: existing, created: false };
    const [pipeline] = await tx.insert(crmPipelines).values({ organizationId: c.organizationId, name: "Sales Pipeline", description: "Default CRM sales pipeline", isDefault: true }).returning();
    const defaults = [
      { name: "New", sortOrder: 10, probability: 10 },
      { name: "Qualified", sortOrder: 20, probability: 25 },
      { name: "Proposal", sortOrder: 30, probability: 50 },
      { name: "Negotiation", sortOrder: 40, probability: 75 },
      { name: "Won", sortOrder: 50, probability: 100, isWon: true },
      { name: "Lost", sortOrder: 60, probability: 0, isLost: true },
    ];
    await tx.insert(crmPipelineStages).values(defaults.map(s => ({ organizationId: c.organizationId, pipelineId: pipeline.id, ...s })));
    await audit(tx, c, "crm.setup.completed", "crm_pipeline", pipeline.id, { pipeline: pipeline.name, stages: defaults.length });
    return { pipeline, created: true };
  });
}

export async function listCustomers(orgId: string, branchId: string, p: any) {
  const f: any[] = [eq(crmCustomers.organizationId, orgId), eq(crmCustomers.branchId, branchId)];
  if (p.status) f.push(eq(crmCustomers.status, p.status));
  if (p.assignedTo) f.push(eq(crmCustomers.assignedTo, p.assignedTo));
  const q = whereText(p.q, [crmCustomers.name, crmCustomers.customerCode, crmCustomers.email, crmCustomers.phone, crmCustomers.legalName]); if (q) f.push(q);
  const [count] = await db.select({ count: sql<number>`count(*)::int` }).from(crmCustomers).where(and(...f));
  const rows = await db.select().from(crmCustomers).where(and(...f)).orderBy(desc(crmCustomers.createdAt)).limit(p.limit).offset((p.page - 1) * p.limit);
  return { customers: rows, pagination: { page: p.page, limit: p.limit, total: count.count, totalPages: Math.ceil(count.count / p.limit) } };
}
export async function createCustomer(c: CrmContext, branchId: string, input: any) {
  return db.transaction(async tx => {
    await validateBranch(tx, c.organizationId, branchId); await validateAssignee(tx, c.organizationId, input.assignedTo, branchId);
    const id = randomUUID();
    const [row] = await tx.insert(crmCustomers).values({
      id, organizationId: c.organizationId, branchId, customerCode: docNumber("CUS", id), customerType: input.customerType,
      name: input.name, legalName: input.legalName ?? null, email: input.email ?? null, phone: input.phone ?? null,
      website: input.website ?? null, taxNumber: input.taxNumber ?? null, source: input.source ?? null,
      notes: input.notes ?? null, assignedTo: input.assignedTo ?? null, createdBy: c.userId,
    }).returning();
    await audit(tx, c, "crm.customer.created", "crm_customer", row.id, row, branchId); return row;
  });
}
export async function updateCustomer(c: CrmContext, branchId: string, id: string, input: any) {
  return db.transaction(async tx => {
    const [old] = await tx.select().from(crmCustomers).where(and(eq(crmCustomers.id, id), eq(crmCustomers.organizationId, c.organizationId), eq(crmCustomers.branchId, branchId))).limit(1);
    if (!old) throw new CrmError("Customer not found.", 404, "CUSTOMER_NOT_FOUND");
    await validateAssignee(tx, c.organizationId, input.assignedTo, branchId);
    const [row] = await tx.update(crmCustomers).set({ ...input, updatedAt: new Date() }).where(and(eq(crmCustomers.id, id), eq(crmCustomers.organizationId, c.organizationId), eq(crmCustomers.branchId, branchId))).returning();
    await audit(tx, c, "crm.customer.updated", "crm_customer", id, { before: old, after: row }, branchId); return row;
  });
}
export async function getCustomer(c: CrmContext, branchId: string, id: string) {
  const [customer] = await db.select().from(crmCustomers).where(and(eq(crmCustomers.id, id), eq(crmCustomers.organizationId, c.organizationId), eq(crmCustomers.branchId, branchId))).limit(1);
  if (!customer) throw new CrmError("Customer not found.", 404, "CUSTOMER_NOT_FOUND");
  const [contacts, groups, activities, tasks, opportunities, quotes] = await Promise.all([
    db.select().from(crmContacts).where(and(eq(crmContacts.organizationId, c.organizationId), eq(crmContacts.customerId, id))).orderBy(desc(crmContacts.isPrimary), asc(crmContacts.name)),
    db.select({ id: crmCustomerGroups.id, name: crmCustomerGroups.name }).from(crmCustomerGroupMembers).innerJoin(crmCustomerGroups, and(eq(crmCustomerGroups.id, crmCustomerGroupMembers.groupId), eq(crmCustomerGroups.organizationId, crmCustomerGroupMembers.organizationId))).where(and(eq(crmCustomerGroupMembers.organizationId, c.organizationId), eq(crmCustomerGroupMembers.customerId, id))),
    db.select().from(crmActivities).where(and(eq(crmActivities.organizationId, c.organizationId), eq(crmActivities.customerId, id))).orderBy(desc(crmActivities.activityAt)).limit(50),
    db.select().from(crmTasks).where(and(eq(crmTasks.organizationId, c.organizationId), eq(crmTasks.customerId, id))).orderBy(desc(crmTasks.createdAt)).limit(50),
    db.select().from(crmOpportunities).where(and(eq(crmOpportunities.organizationId, c.organizationId), eq(crmOpportunities.customerId, id))).orderBy(desc(crmOpportunities.createdAt)),
    db.select().from(crmQuotes).where(and(eq(crmQuotes.organizationId, c.organizationId), eq(crmQuotes.customerId, id))).orderBy(desc(crmQuotes.createdAt)),
  ]);
  return { customer, contacts, groups, activities, tasks, opportunities, quotes };
}

export async function addContact(c: CrmContext, branchId: string, customerId: string, input: any) {
  return db.transaction(async tx => {
    await customerExists(tx, c.organizationId, branchId, customerId);
    if (input.isPrimary) await tx.update(crmContacts).set({ isPrimary: false, updatedAt: new Date() }).where(and(eq(crmContacts.organizationId, c.organizationId), eq(crmContacts.customerId, customerId)));
    const [row] = await tx.insert(crmContacts).values({ organizationId: c.organizationId, branchId, customerId, ...input }).returning();
    await audit(tx, c, "crm.contact.created", "crm_contact", row.id, row, branchId); return row;
  });
}
export async function listContacts(orgId: string, branchId: string, customerId: string) {
  await customerExists(db, orgId, branchId, customerId);
  return db.select().from(crmContacts).where(and(eq(crmContacts.organizationId, orgId), eq(crmContacts.branchId, branchId), eq(crmContacts.customerId, customerId))).orderBy(desc(crmContacts.isPrimary), asc(crmContacts.name));
}

export async function updateContact(c: CrmContext, branchId: string, customerId: string, contactId: string, input: any) {
  return db.transaction(async tx => {
    await customerExists(tx, c.organizationId, branchId, customerId);
    const [old] = await tx.select().from(crmContacts).where(and(eq(crmContacts.id, contactId), eq(crmContacts.organizationId, c.organizationId), eq(crmContacts.branchId, branchId), eq(crmContacts.customerId, customerId))).limit(1);
    if (!old) throw new CrmError("Contact not found.", 404, "CONTACT_NOT_FOUND");
    if (input.isPrimary === true) await tx.update(crmContacts).set({ isPrimary: false, updatedAt: new Date() }).where(and(eq(crmContacts.organizationId, c.organizationId), eq(crmContacts.customerId, customerId)));
    const [row] = await tx.update(crmContacts).set({ ...input, updatedAt: new Date() }).where(eq(crmContacts.id, contactId)).returning();
    await audit(tx, c, "crm.contact.updated", "crm_contact", contactId, { before: old, after: row }, branchId); return row;
  });
}
export async function listGroups(orgId: string) { return db.select().from(crmCustomerGroups).where(eq(crmCustomerGroups.organizationId, orgId)).orderBy(asc(crmCustomerGroups.name)); }
export async function createGroup(c: CrmContext, input: any) {
  return db.transaction(async tx => { const [row] = await tx.insert(crmCustomerGroups).values({ organizationId: c.organizationId, ...input }).returning(); await audit(tx, c, "crm.customer_group.created", "crm_customer_group", row.id, row); return row; });
}
export async function addCustomerToGroup(c: CrmContext, groupId: string, customerId: string, branchId: string) {
  return db.transaction(async tx => {
    await customerExists(tx, c.organizationId, branchId, customerId);
    const [g] = await tx.select({ id: crmCustomerGroups.id }).from(crmCustomerGroups).where(and(eq(crmCustomerGroups.id, groupId), eq(crmCustomerGroups.organizationId, c.organizationId))).limit(1);
    if (!g) throw new CrmError("Customer group not found.", 404, "GROUP_NOT_FOUND");
    await tx.insert(crmCustomerGroupMembers).values({ organizationId: c.organizationId, groupId, customerId }).onConflictDoNothing();
    await audit(tx, c, "crm.customer_group.member_added", "crm_customer_group", groupId, { customerId }, branchId);
    return { groupId, customerId };
  });
}
export async function removeCustomerFromGroup(c: CrmContext, groupId: string, customerId: string, branchId: string) {
  return db.transaction(async tx => {
    await customerExists(tx, c.organizationId, branchId, customerId);
    await tx.delete(crmCustomerGroupMembers).where(and(eq(crmCustomerGroupMembers.organizationId, c.organizationId), eq(crmCustomerGroupMembers.groupId, groupId), eq(crmCustomerGroupMembers.customerId, customerId)));
    await audit(tx, c, "crm.customer_group.member_removed", "crm_customer_group", groupId, { customerId }, branchId);
    return { groupId, customerId, removed: true };
  });
}

export async function listLeads(orgId: string, branchId: string, p: any) {
  const f: any[] = [eq(crmLeads.organizationId, orgId), eq(crmLeads.branchId, branchId)];
  if (p.status) f.push(eq(crmLeads.status, p.status)); if (p.assignedTo) f.push(eq(crmLeads.assignedTo, p.assignedTo));
  if (p.from) f.push(gte(crmLeads.createdAt, new Date(`${p.from}T00:00:00.000Z`))); if (p.to) f.push(lte(crmLeads.createdAt, new Date(`${p.to}T23:59:59.999Z`)));
  const q = whereText(p.q, [crmLeads.leadNumber, crmLeads.contactName, crmLeads.companyName, crmLeads.email, crmLeads.phone]); if (q) f.push(q);
  const [count] = await db.select({ count: sql<number>`count(*)::int` }).from(crmLeads).where(and(...f));
  const rows = await db.select().from(crmLeads).where(and(...f)).orderBy(desc(crmLeads.createdAt)).limit(p.limit).offset((p.page - 1) * p.limit);
  return { leads: rows, pagination: { page: p.page, limit: p.limit, total: count.count, totalPages: Math.ceil(count.count / p.limit) } };
}
export async function createLead(c: CrmContext, branchId: string, input: any) {
  return db.transaction(async tx => {
    await validateBranch(tx, c.organizationId, branchId); await validateAssignee(tx, c.organizationId, input.assignedTo, branchId);
    const id = randomUUID();
    const [row] = await tx.insert(crmLeads).values({ id, organizationId: c.organizationId, branchId, leadNumber: docNumber("LED", id), ...input, estimatedValue: input.estimatedValue.toFixed(2), currency: input.currency ?? c.defaultCurrency, createdBy: c.userId }).returning();
    await audit(tx, c, "crm.lead.created", "crm_lead", row.id, row, branchId); return row;
  });
}
export async function updateLead(c: CrmContext, branchId: string, id: string, input: any) {
  return db.transaction(async tx => {
    const [old] = await tx.select().from(crmLeads).where(and(eq(crmLeads.id, id), eq(crmLeads.organizationId, c.organizationId), eq(crmLeads.branchId, branchId))).limit(1);
    if (!old) throw new CrmError("Lead not found.", 404, "LEAD_NOT_FOUND");
    if (old.status === "converted") throw new CrmError("Converted leads cannot be edited.", 409, "LEAD_ALREADY_CONVERTED");
    await validateAssignee(tx, c.organizationId, input.assignedTo, branchId);
    const [row] = await tx.update(crmLeads).set({ ...input, estimatedValue: input.estimatedValue === undefined ? undefined : input.estimatedValue.toFixed(2), updatedAt: new Date() }).where(eq(crmLeads.id, id)).returning();
    await audit(tx, c, "crm.lead.updated", "crm_lead", id, { before: old, after: row }, branchId); return row;
  });
}
export async function getLead(c: CrmContext, branchId: string, leadId: string) {
  const [lead] = await db.select().from(crmLeads).where(and(eq(crmLeads.id, leadId), eq(crmLeads.organizationId, c.organizationId), eq(crmLeads.branchId, branchId))).limit(1);
  if (!lead) throw new CrmError("Lead not found.", 404, "LEAD_NOT_FOUND");
  const [activities, tasks, opportunities] = await Promise.all([
    db.select().from(crmActivities).where(and(eq(crmActivities.organizationId, c.organizationId), eq(crmActivities.leadId, leadId))).orderBy(desc(crmActivities.activityAt)),
    db.select().from(crmTasks).where(and(eq(crmTasks.organizationId, c.organizationId), eq(crmTasks.leadId, leadId))).orderBy(desc(crmTasks.createdAt)),
    db.select().from(crmOpportunities).where(and(eq(crmOpportunities.organizationId, c.organizationId), eq(crmOpportunities.leadId, leadId))).orderBy(desc(crmOpportunities.createdAt)),
  ]);
  return { lead, activities, tasks, opportunities };
}
export async function convertLead(c: CrmContext, branchId: string, leadId: string, input: any) {
  return db.transaction(async tx => {
    const [lead] = await tx.select().from(crmLeads).where(and(eq(crmLeads.id, leadId), eq(crmLeads.organizationId, c.organizationId), eq(crmLeads.branchId, branchId))).limit(1);
    if (!lead) throw new CrmError("Lead not found.", 404, "LEAD_NOT_FOUND");
    if (lead.status === "converted") throw new CrmError("This lead has already been converted.", 409, "LEAD_ALREADY_CONVERTED");
    const id = randomUUID();
    const [customer] = await tx.insert(crmCustomers).values({
      id, organizationId: c.organizationId, branchId, customerCode: docNumber("CUS", id),
      customerType: input.customerType ?? "individual", name: input.customerName ?? lead.companyName ?? lead.contactName,
      email: lead.email, phone: lead.phone, source: lead.source, assignedTo: lead.assignedTo, createdBy: c.userId,
    }).returning();
    const [updated] = await tx.update(crmLeads).set({ status: "converted", customerId: customer.id, convertedAt: new Date(), updatedAt: new Date() }).where(eq(crmLeads.id, leadId)).returning();
    await audit(tx, c, "crm.lead.converted", "crm_lead", leadId, { customerId: customer.id }, branchId);
    await audit(tx, c, "crm.customer.created_from_lead", "crm_customer", customer.id, customer, branchId);
    return { lead: updated, customer };
  });
}

export async function listPipelines(orgId: string) {
  const pipelines = await db.select().from(crmPipelines).where(and(eq(crmPipelines.organizationId, orgId), eq(crmPipelines.isActive, true))).orderBy(desc(crmPipelines.isDefault), asc(crmPipelines.name));
  const stages = await db.select().from(crmPipelineStages).where(eq(crmPipelineStages.organizationId, orgId)).orderBy(asc(crmPipelineStages.sortOrder));
  return pipelines.map(p => ({ ...p, stages: stages.filter(s => s.pipelineId === p.id) }));
}
export async function createPipeline(c: CrmContext, input: any) {
  return db.transaction(async tx => {
    if (input.isDefault) await tx.update(crmPipelines).set({ isDefault: false, updatedAt: new Date() }).where(eq(crmPipelines.organizationId, c.organizationId));
    const [row] = await tx.insert(crmPipelines).values({ organizationId: c.organizationId, ...input }).returning();
    await audit(tx, c, "crm.pipeline.created", "crm_pipeline", row.id, row); return row;
  });
}
export async function createStage(c: CrmContext, pipelineId: string, input: any) {
  return db.transaction(async tx => {
    const [p] = await tx.select({ id: crmPipelines.id }).from(crmPipelines).where(and(eq(crmPipelines.id, pipelineId), eq(crmPipelines.organizationId, c.organizationId), eq(crmPipelines.isActive, true))).limit(1);
    if (!p) throw new CrmError("Active pipeline not found.", 404, "PIPELINE_NOT_FOUND");
    if (input.isWon || input.isLost) {
      const [terminal] = await tx.select({ id: crmPipelineStages.id }).from(crmPipelineStages).where(and(eq(crmPipelineStages.organizationId, c.organizationId), eq(crmPipelineStages.pipelineId, pipelineId), eq(crmPipelineStages.isWon, input.isWon), eq(crmPipelineStages.isLost, input.isLost))).limit(1);
      if (terminal) throw new CrmError("This pipeline already has a stage with that terminal outcome.", 409, "TERMINAL_STAGE_EXISTS");
    }
    const [row] = await tx.insert(crmPipelineStages).values({ organizationId: c.organizationId, pipelineId, ...input }).returning();
    await audit(tx, c, "crm.pipeline_stage.created", "crm_pipeline_stage", row.id, row); return row;
  });
}
async function validatePipelineStage(tx: any, orgId: string, pipelineId: string, stageId: string) {
  const [stage] = await tx.select().from(crmPipelineStages).where(and(eq(crmPipelineStages.id, stageId), eq(crmPipelineStages.organizationId, orgId), eq(crmPipelineStages.pipelineId, pipelineId))).limit(1);
  if (!stage) throw new CrmError("The selected stage does not belong to this pipeline.", 400, "INVALID_PIPELINE_STAGE");
  return stage;
}
export async function listOpportunities(orgId: string, branchId: string, p: any) {
  const f: any[] = [eq(crmOpportunities.organizationId, orgId), eq(crmOpportunities.branchId, branchId)];
  if (p.status) f.push(eq(crmOpportunities.status, p.status)); if (p.assignedTo) f.push(eq(crmOpportunities.assignedTo, p.assignedTo));
  const q = whereText(p.q, [crmOpportunities.opportunityNumber, crmOpportunities.name]); if (q) f.push(q);
  const rows = await db.select().from(crmOpportunities).where(and(...f)).orderBy(desc(crmOpportunities.createdAt)).limit(p.limit).offset((p.page - 1) * p.limit);
  const [count] = await db.select({ count: sql<number>`count(*)::int` }).from(crmOpportunities).where(and(...f));
  return { opportunities: rows, pagination: { page: p.page, limit: p.limit, total: count.count, totalPages: Math.ceil(count.count / p.limit) } };
}
export async function createOpportunity(c: CrmContext, branchId: string, input: any) {
  return db.transaction(async tx => {
    await validateBranch(tx, c.organizationId, branchId); await validateAssignee(tx, c.organizationId, input.assignedTo, branchId);
    if (input.customerId) await customerExists(tx, c.organizationId, branchId, input.customerId);
    if (input.leadId) await leadExists(tx, c.organizationId, branchId, input.leadId);
    const stage = await validatePipelineStage(tx, c.organizationId, input.pipelineId, input.stageId);
    const id = randomUUID();
    const [row] = await tx.insert(crmOpportunities).values({
      id, organizationId: c.organizationId, branchId, opportunityNumber: docNumber("OPP", id), ...input, amount: input.amount.toFixed(2),
      currency: input.currency ?? c.defaultCurrency, status: stage.isWon ? "won" : stage.isLost ? "lost" : "open", createdBy: c.userId,
    }).returning();
    await audit(tx, c, "crm.opportunity.created", "crm_opportunity", row.id, row, branchId); return row;
  });
}
export async function updateOpportunity(c: CrmContext, branchId: string, id: string, input: any) {
  return db.transaction(async tx => {
    const [old] = await tx.select().from(crmOpportunities).where(and(eq(crmOpportunities.id, id), eq(crmOpportunities.organizationId, c.organizationId), eq(crmOpportunities.branchId, branchId))).limit(1);
    if (!old) throw new CrmError("Opportunity not found.", 404, "OPPORTUNITY_NOT_FOUND");
    if (old.status !== "open") throw new CrmError("Closed opportunities cannot be edited.", 409, "OPPORTUNITY_CLOSED");
    await validateAssignee(tx, c.organizationId, input.assignedTo, branchId);
    let status = input.status ?? old.status;
    if (input.stageId) {
      const stage = await validatePipelineStage(tx, c.organizationId, old.pipelineId, input.stageId);
      if (stage.isWon) status = "won"; else if (stage.isLost) status = "lost"; else if (input.status === "won" || input.status === "lost") throw new CrmError("Move the opportunity to a terminal pipeline stage to close it.", 400, "TERMINAL_STAGE_REQUIRED");
    }
    if (input.status === "won" || input.status === "lost") {
      const stages = await tx.select().from(crmPipelineStages).where(and(eq(crmPipelineStages.organizationId, c.organizationId), eq(crmPipelineStages.pipelineId, old.pipelineId), eq(crmPipelineStages.isWon, input.status === "won"), eq(crmPipelineStages.isLost, input.status === "lost"))).limit(1);
      if (stages[0]) input.stageId = stages[0].id;
      else throw new CrmError("Configure a matching won/lost stage before closing opportunities.", 409, "TERMINAL_STAGE_MISSING");
    }
    const [row] = await tx.update(crmOpportunities).set({ ...input, amount: input.amount === undefined ? undefined : input.amount.toFixed(2), status, updatedAt: new Date() }).where(eq(crmOpportunities.id, id)).returning();
    await audit(tx, c, "crm.opportunity.updated", "crm_opportunity", id, { before: old, after: row }, branchId); return row;
  });
}

export async function getOpportunity(c: CrmContext, branchId: string, id: string) {
  const [opportunity] = await db.select().from(crmOpportunities).where(and(eq(crmOpportunities.id, id), eq(crmOpportunities.organizationId, c.organizationId), eq(crmOpportunities.branchId, branchId))).limit(1);
  if (!opportunity) throw new CrmError("Opportunity not found.", 404, "OPPORTUNITY_NOT_FOUND");
  const [activities, tasks, quotes] = await Promise.all([
    db.select().from(crmActivities).where(and(eq(crmActivities.organizationId, c.organizationId), eq(crmActivities.opportunityId, id))).orderBy(desc(crmActivities.activityAt)),
    db.select().from(crmTasks).where(and(eq(crmTasks.organizationId, c.organizationId), eq(crmTasks.opportunityId, id))).orderBy(desc(crmTasks.createdAt)),
    db.select().from(crmQuotes).where(and(eq(crmQuotes.organizationId, c.organizationId), eq(crmQuotes.opportunityId, id))).orderBy(desc(crmQuotes.createdAt)),
  ]);
  return { opportunity, activities, tasks, quotes };
}
export async function createActivity(c: CrmContext, branchId: string, input: any) {
  return db.transaction(async tx => {
    await validateBranch(tx, c.organizationId, branchId); await validateAssignee(tx, c.organizationId, input.assignedTo, branchId);
    if (input.customerId) await customerExists(tx, c.organizationId, branchId, input.customerId);
    if (input.leadId) await leadExists(tx, c.organizationId, branchId, input.leadId);
    if (input.opportunityId) { const [o] = await tx.select({ id: crmOpportunities.id }).from(crmOpportunities).where(and(eq(crmOpportunities.id, input.opportunityId), eq(crmOpportunities.organizationId, c.organizationId), eq(crmOpportunities.branchId, branchId))).limit(1); if (!o) throw new CrmError("Opportunity not found.", 404, "OPPORTUNITY_NOT_FOUND"); }
    const [row] = await tx.insert(crmActivities).values({ ...input, organizationId: c.organizationId, branchId, activityAt: new Date(input.activityAt), createdBy: c.userId }).returning();
    await audit(tx, c, "crm.activity.created", "crm_activity", row.id, row, branchId); return row;
  });
}
export async function listActivities(orgId: string, branchId: string, p: any) {
  const f: any[] = [eq(crmActivities.organizationId, orgId), eq(crmActivities.branchId, branchId)];
  if (p.customerId) f.push(eq(crmActivities.customerId, p.customerId)); if (p.leadId) f.push(eq(crmActivities.leadId, p.leadId)); if (p.opportunityId) f.push(eq(crmActivities.opportunityId, p.opportunityId));
  return db.select().from(crmActivities).where(and(...f)).orderBy(desc(crmActivities.activityAt)).limit(p.limit).offset((p.page - 1) * p.limit);
}
export async function createTask(c: CrmContext, branchId: string, input: any) {
  return db.transaction(async tx => {
    await validateBranch(tx, c.organizationId, branchId); await validateAssignee(tx, c.organizationId, input.assignedTo, branchId);
    if (input.customerId) await customerExists(tx, c.organizationId, branchId, input.customerId);
    if (input.leadId) await leadExists(tx, c.organizationId, branchId, input.leadId);
    if (input.opportunityId) { const [o] = await tx.select({ id: crmOpportunities.id }).from(crmOpportunities).where(and(eq(crmOpportunities.id, input.opportunityId), eq(crmOpportunities.organizationId, c.organizationId), eq(crmOpportunities.branchId, branchId))).limit(1); if (!o) throw new CrmError("Opportunity not found.", 404, "OPPORTUNITY_NOT_FOUND"); }
    const [row] = await tx.insert(crmTasks).values({ ...input, organizationId: c.organizationId, branchId, dueAt: input.dueAt ? new Date(input.dueAt) : null, createdBy: c.userId }).returning();
    await audit(tx, c, "crm.task.created", "crm_task", row.id, row, branchId); return row;
  });
}
export async function listTasks(orgId: string, branchId: string, p: any) {
  const f: any[] = [eq(crmTasks.organizationId, orgId), eq(crmTasks.branchId, branchId)];
  if (p.status) f.push(eq(crmTasks.status, p.status)); if (p.assignedTo) f.push(eq(crmTasks.assignedTo, p.assignedTo));
  if (p.from) f.push(gte(crmTasks.dueAt, new Date(`${p.from}T00:00:00.000Z`))); if (p.to) f.push(lte(crmTasks.dueAt, new Date(`${p.to}T23:59:59.999Z`)));
  const q = whereText(p.q, [crmTasks.title, crmTasks.description]); if (q) f.push(q);
  const [count] = await db.select({ count: sql<number>`count(*)::int` }).from(crmTasks).where(and(...f));
  const rows = await db.select().from(crmTasks).where(and(...f)).orderBy(asc(crmTasks.dueAt), desc(crmTasks.createdAt)).limit(p.limit).offset((p.page - 1) * p.limit);
  return { tasks: rows, pagination: { page: p.page, limit: p.limit, total: count.count, totalPages: Math.ceil(count.count / p.limit) } };
}
export async function updateTask(c: CrmContext, branchId: string, id: string, input: any) {
  return db.transaction(async tx => {
    const [old] = await tx.select().from(crmTasks).where(and(eq(crmTasks.id, id), eq(crmTasks.organizationId, c.organizationId), eq(crmTasks.branchId, branchId))).limit(1);
    if (!old) throw new CrmError("Task not found.", 404, "TASK_NOT_FOUND");
    await validateAssignee(tx, c.organizationId, input.assignedTo, branchId);
    const status = input.status ?? old.status;
    const [row] = await tx.update(crmTasks).set({ ...input, dueAt: input.dueAt === undefined ? old.dueAt : input.dueAt ? new Date(input.dueAt) : null, status, completedAt: status === "completed" ? (old.completedAt ?? new Date()) : status === "open" || status === "in_progress" ? null : old.completedAt, updatedAt: new Date() }).where(eq(crmTasks.id, id)).returning();
    await audit(tx, c, "crm.task.updated", "crm_task", id, { before: old, after: row }, branchId); return row;
  });
}

export async function createQuote(c: CrmContext, branchId: string, input: any) {
  return db.transaction(async tx => {
    await validateBranch(tx, c.organizationId, branchId); await customerExists(tx, c.organizationId, branchId, input.customerId);
    if (input.opportunityId) { const [o] = await tx.select({ id: crmOpportunities.id }).from(crmOpportunities).where(and(eq(crmOpportunities.id, input.opportunityId), eq(crmOpportunities.organizationId, c.organizationId), eq(crmOpportunities.branchId, branchId))).limit(1); if (!o) throw new CrmError("Opportunity not found.", 404, "OPPORTUNITY_NOT_FOUND"); }
    const subtotal = money(input.lines.reduce((s: any, l: any) => s + l.quantity * l.unitPrice, 0));
    const lineDiscount = money(input.lines.reduce((s: any, l: any) => s + l.discountAmount, 0));
    if (input.discountTotal + lineDiscount > subtotal) throw new CrmError("Total discounts cannot exceed the quote subtotal.", 400, "INVALID_DISCOUNT");
    const taxTotal = money(input.lines.reduce((s: any, l: any) => s + l.taxAmount, 0));
    const total = money(subtotal - lineDiscount - input.discountTotal + taxTotal);
    if (total < 0) throw new CrmError("Quote total cannot be negative.", 400, "INVALID_QUOTE_TOTAL");
    const id = randomUUID();
    const [quote] = await tx.insert(crmQuotes).values({ id, organizationId: c.organizationId, branchId, quoteNumber: docNumber("QUO", id), customerId: input.customerId, opportunityId: input.opportunityId ?? null, issueDate: input.issueDate, expiryDate: input.expiryDate, currency: input.currency, subtotal: subtotal.toFixed(2), discountTotal: (lineDiscount + input.discountTotal).toFixed(2), taxTotal: taxTotal.toFixed(2), total: total.toFixed(2), notes: input.notes ?? null, createdBy: c.userId }).returning();
    await tx.insert(crmQuoteLines).values(input.lines.map((l: any) => ({ organizationId: c.organizationId, quoteId: id, description: l.description, quantity: String(l.quantity), unitPrice: l.unitPrice.toFixed(2), discountAmount: l.discountAmount.toFixed(2), taxAmount: l.taxAmount.toFixed(2), lineTotal: money(l.quantity * l.unitPrice - l.discountAmount + l.taxAmount).toFixed(2) })));
    await audit(tx, c, "crm.quote.created", "crm_quote", id, quote, branchId); return { quote, lines: await tx.select().from(crmQuoteLines).where(and(eq(crmQuoteLines.organizationId, c.organizationId), eq(crmQuoteLines.quoteId, id))) };
  });
}
export async function listQuotes(orgId: string, branchId: string, p: any) {
  const f: any[] = [eq(crmQuotes.organizationId, orgId), eq(crmQuotes.branchId, branchId)]; if (p.status) f.push(eq(crmQuotes.status, p.status));
  const q = whereText(p.q, [crmQuotes.quoteNumber]); if (q) f.push(q);
  const [count] = await db.select({ count: sql<number>`count(*)::int` }).from(crmQuotes).where(and(...f));
  const rows = await db.select().from(crmQuotes).where(and(...f)).orderBy(desc(crmQuotes.createdAt)).limit(p.limit).offset((p.page - 1) * p.limit);
  return { quotes: rows, pagination: { page: p.page, limit: p.limit, total: count.count, totalPages: Math.ceil(count.count / p.limit) } };
}
export async function getQuote(orgId: string, branchId: string, id: string) {
  const [quote] = await db.select().from(crmQuotes).where(and(eq(crmQuotes.id, id), eq(crmQuotes.organizationId, orgId), eq(crmQuotes.branchId, branchId))).limit(1);
  if (!quote) throw new CrmError("Quote not found.", 404, "QUOTE_NOT_FOUND");
  const lines = await db.select().from(crmQuoteLines).where(and(eq(crmQuoteLines.organizationId, orgId), eq(crmQuoteLines.quoteId, id)));
  return { quote, lines };
}
export async function updateQuoteStatus(c: CrmContext, branchId: string, id: string, status: string) {
  return db.transaction(async tx => {
    const [old] = await tx.select().from(crmQuotes).where(and(eq(crmQuotes.id, id), eq(crmQuotes.organizationId, c.organizationId), eq(crmQuotes.branchId, branchId))).limit(1);
    if (!old) throw new CrmError("Quote not found.", 404, "QUOTE_NOT_FOUND");
    const allowed: Record<string, string[]> = { draft: ["sent", "cancelled"], sent: ["accepted", "rejected", "cancelled"], accepted: [], rejected: [], expired: [], cancelled: [] };
    if (!allowed[old.status]?.includes(status)) throw new CrmError(`A quote cannot move from ${old.status} to ${status}.`, 409, "INVALID_QUOTE_TRANSITION");
    if (status === "sent" && old.expiryDate < new Date().toISOString().slice(0, 10)) throw new CrmError("An expired quote cannot be sent.", 409, "QUOTE_EXPIRED");
    const [row] = await tx.update(crmQuotes).set({ status, updatedAt: new Date() }).where(eq(crmQuotes.id, id)).returning();
    await audit(tx, c, `crm.quote.${status}`, "crm_quote", id, { before: old, after: row }, branchId); return row;
  });
}

export async function getCrmDashboard(orgId: string, branchId: string) {
  const [customers, leads, openOpps, wonOpps, openTasks, overdueTasks, quoteStats] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(crmCustomers).where(and(eq(crmCustomers.organizationId, orgId), eq(crmCustomers.branchId, branchId), eq(crmCustomers.status, "active"))),
    db.select({ count: sql<number>`count(*)::int` }).from(crmLeads).where(and(eq(crmLeads.organizationId, orgId), eq(crmLeads.branchId, branchId), inArray(crmLeads.status, ["new", "contacted", "qualified"]))),
    db.select({ count: sql<number>`count(*)::int`, value: sql<string>`coalesce(sum(${crmOpportunities.amount}),0)::text` }).from(crmOpportunities).where(and(eq(crmOpportunities.organizationId, orgId), eq(crmOpportunities.branchId, branchId), eq(crmOpportunities.status, "open"))),
    db.select({ count: sql<number>`count(*)::int`, value: sql<string>`coalesce(sum(${crmOpportunities.amount}),0)::text` }).from(crmOpportunities).where(and(eq(crmOpportunities.organizationId, orgId), eq(crmOpportunities.branchId, branchId), eq(crmOpportunities.status, "won"))),
    db.select({ count: sql<number>`count(*)::int` }).from(crmTasks).where(and(eq(crmTasks.organizationId, orgId), eq(crmTasks.branchId, branchId), inArray(crmTasks.status, ["open", "in_progress"]))),
    db.select({ count: sql<number>`count(*)::int` }).from(crmTasks).where(and(eq(crmTasks.organizationId, orgId), eq(crmTasks.branchId, branchId), inArray(crmTasks.status, ["open", "in_progress"]), lte(crmTasks.dueAt, new Date()))),
    db.select({ count: sql<number>`count(*)::int` }).from(crmQuotes).where(and(eq(crmQuotes.organizationId, orgId), eq(crmQuotes.branchId, branchId), eq(crmQuotes.status, "sent"))),
  ]);
  return { customers: customers[0]?.count ?? 0, activeLeads: leads[0]?.count ?? 0, openOpportunities: openOpps[0]?.count ?? 0, openOpportunityValue: num(openOpps[0]?.value), wonOpportunities: wonOpps[0]?.count ?? 0, wonOpportunityValue: num(wonOpps[0]?.value), openTasks: openTasks[0]?.count ?? 0, overdueTasks: overdueTasks[0]?.count ?? 0, quotesAwaitingResponse: quoteStats[0]?.count ?? 0 };
}
export async function getCrmReports(orgId: string, branchId: string) {
  const [leadStatuses, opportunityStages, taskStatuses, quoteStatuses] = await Promise.all([
    db.select({ status: crmLeads.status, count: sql<number>`count(*)::int` }).from(crmLeads).where(and(eq(crmLeads.organizationId, orgId), eq(crmLeads.branchId, branchId))).groupBy(crmLeads.status),
    db.select({ pipelineId: crmOpportunities.pipelineId, stageId: crmOpportunities.stageId, count: sql<number>`count(*)::int`, value: sql<string>`coalesce(sum(${crmOpportunities.amount}),0)::text` }).from(crmOpportunities).where(and(eq(crmOpportunities.organizationId, orgId), eq(crmOpportunities.branchId, branchId), eq(crmOpportunities.status, "open"))).groupBy(crmOpportunities.pipelineId, crmOpportunities.stageId),
    db.select({ status: crmTasks.status, count: sql<number>`count(*)::int` }).from(crmTasks).where(and(eq(crmTasks.organizationId, orgId), eq(crmTasks.branchId, branchId))).groupBy(crmTasks.status),
    db.select({ status: crmQuotes.status, count: sql<number>`count(*)::int`, value: sql<string>`coalesce(sum(${crmQuotes.total}),0)::text` }).from(crmQuotes).where(and(eq(crmQuotes.organizationId, orgId), eq(crmQuotes.branchId, branchId))).groupBy(crmQuotes.status),
  ]);
  return { leadStatuses, opportunityStages, taskStatuses, quoteStatuses };
}

export async function convertAcceptedQuoteToInvoice(c: CrmContext, branchId: string, quoteId: string) {
  return db.transaction(async tx => {
    const [quote] = await tx.select().from(crmQuotes).where(and(
      eq(crmQuotes.id, quoteId), eq(crmQuotes.organizationId, c.organizationId), eq(crmQuotes.branchId, branchId)
    )).for("update").limit(1);
    if (!quote) throw new CrmError("Quote not found in this branch.", 404, "QUOTE_NOT_FOUND");
    if (quote.convertedInvoiceId) {
      const [invoice] = await tx.select().from(financeInvoices).where(and(
        eq(financeInvoices.id, quote.convertedInvoiceId), eq(financeInvoices.organizationId, c.organizationId)
      )).limit(1);
      return { invoice, created: false };
    }
    if (quote.status !== "accepted") throw new CrmError("Only accepted quotes can be converted to Finance invoices.", 409, "QUOTE_NOT_ACCEPTED");
    const [financeModule] = await tx.select({ id: modules.id }).from(modules).where(eq(modules.key, "finance")).limit(1);
    if (!financeModule) throw new CrmError("Finance module is not registered.", 409, "FINANCE_MODULE_NOT_REGISTERED");
    const [enabled] = await tx.select({ id: organizationModules.id }).from(organizationModules).where(and(
      eq(organizationModules.organizationId, c.organizationId), eq(organizationModules.moduleId, financeModule.id), eq(organizationModules.status, "enabled")
    )).limit(1);
    if (!enabled) throw new CrmError("Finance must be enabled for this organization before converting quotes.", 409, "FINANCE_MODULE_DISABLED");
    const [customer] = await tx.select().from(crmCustomers).where(and(
      eq(crmCustomers.id, quote.customerId), eq(crmCustomers.organizationId, c.organizationId), eq(crmCustomers.branchId, branchId)
    )).limit(1);
    if (!customer) throw new CrmError("The quote customer could not be found.", 404, "QUOTE_CUSTOMER_NOT_FOUND");
    const [revenue] = await tx.select().from(financeAccounts).where(and(
      eq(financeAccounts.organizationId, c.organizationId), eq(financeAccounts.code, "4000"),
      eq(financeAccounts.accountType, "revenue"), eq(financeAccounts.isActive, true)
    )).limit(1);
    if (!revenue) throw new CrmError("The default Sales Revenue account (4000) is missing or inactive. Run Finance setup.", 409, "FINANCE_REVENUE_ACCOUNT_MISSING");
    const quoteLines = await tx.select().from(crmQuoteLines).where(and(
      eq(crmQuoteLines.organizationId, c.organizationId), eq(crmQuoteLines.quoteId, quote.id)
    ));
    if (!quoteLines.length) throw new CrmError("The accepted quote has no lines.", 409, "QUOTE_LINES_MISSING");
    const invoiceNumber = `CRM-${quote.id.toUpperCase()}`;
    const [invoice] = await tx.insert(financeInvoices).values({
      organizationId: c.organizationId, branchId, invoiceNumber, customerName: customer.name,
      customerEmail: customer.email ?? null, customerPhone: customer.phone ?? null,
      issueDate: quote.issueDate, dueDate: quote.expiryDate, currency: quote.currency,
      subtotal: quote.subtotal, discountTotal: quote.discountTotal, taxTotal: quote.taxTotal, total: quote.total,
      amountPaid: "0", status: "draft", notes: `Converted from CRM quote ${quote.quoteNumber}. ${quote.notes ?? ""}`.trim(),
      createdBy: c.userId
    }).returning();
    await tx.insert(financeInvoiceLines).values(quoteLines.map((line: any) => ({
      organizationId: c.organizationId, invoiceId: invoice.id, description: line.description,
      quantity: line.quantity, unitPrice: line.unitPrice, discountAmount: line.discountAmount,
      taxAmount: line.taxAmount, lineTotal: line.lineTotal, revenueAccountId: revenue.id
    })));
    const [updatedQuote] = await tx.update(crmQuotes).set({ convertedInvoiceId: invoice.id, updatedAt: new Date() })
      .where(and(eq(crmQuotes.id, quote.id), eq(crmQuotes.organizationId, c.organizationId))).returning();
    await audit(tx, c, "crm.quote.converted_to_finance_invoice", "crm_quote", quote.id,
      { quoteNumber: quote.quoteNumber, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber }, branchId);
    const [finance] = await tx.select({ id: modules.id }).from(modules).where(eq(modules.key, "finance")).limit(1);
    await tx.insert(auditLogs).values({
      organizationId: c.organizationId, userId: c.userId, branchId, moduleId: finance?.id ?? null,
      action: "finance.invoice.created_from_crm_quote", entityType: "finance_invoice", entityId: invoice.id,
      newValues: { invoiceNumber: invoice.invoiceNumber, sourceQuoteId: quote.id, sourceQuoteNumber: quote.quoteNumber },
      metadata: { source: "crm_integration" }, outcome: "success", ipAddress: c.ipAddress, userAgent: c.userAgent
    });
    return { invoice, quote: updatedQuote, created: true };
  });
}
