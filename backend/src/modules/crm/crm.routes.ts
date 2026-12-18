import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireOrganizationContext } from "../../middleware/organization.middleware";
import { requireModule } from "../../middleware/module.middleware";
import { requireInventoryBranchAccess, requireInventoryPermission } from "../../middleware/inventory.middleware";
import * as c from "./crm.controller";

export const crmRouter = Router();
crmRouter.use(authenticate, requireOrganizationContext, requireModule("crm"));

crmRouter.post("/setup", requireInventoryPermission("crm.setup.manage"), c.setupHandler);
crmRouter.get("/groups", requireInventoryPermission("crm.groups.read"), c.groupsHandler);
crmRouter.post("/groups", requireInventoryPermission("crm.groups.manage"), c.createGroupHandler);
crmRouter.get("/pipelines", requireInventoryPermission("crm.pipeline.read"), c.pipelinesHandler);
crmRouter.post("/pipelines", requireInventoryPermission("crm.pipeline.manage"), c.createPipelineHandler);
crmRouter.post("/pipelines/:pipelineId/stages", requireInventoryPermission("crm.pipeline.manage"), c.createStageHandler);

crmRouter.use("/branches/:branchId", requireInventoryBranchAccess);
crmRouter.get("/branches/:branchId/dashboard", requireInventoryPermission("crm.dashboard.read"), c.dashboardHandler);
crmRouter.get("/branches/:branchId/reports", requireInventoryPermission("crm.reports.read"), c.reportsHandler);

crmRouter.get("/branches/:branchId/customers", requireInventoryPermission("crm.customers.read"), c.customersHandler);
crmRouter.post("/branches/:branchId/customers", requireInventoryPermission("crm.customers.manage"), c.createCustomerHandler);
crmRouter.get("/branches/:branchId/customers/:customerId", requireInventoryPermission("crm.customers.read"), c.getCustomerHandler);
crmRouter.patch("/branches/:branchId/customers/:customerId", requireInventoryPermission("crm.customers.manage"), c.updateCustomerHandler);
crmRouter.get("/branches/:branchId/customers/:customerId/contacts", requireInventoryPermission("crm.customers.read"), c.contactsHandler);
crmRouter.post("/branches/:branchId/customers/:customerId/contacts", requireInventoryPermission("crm.customers.manage"), c.createContactHandler);
crmRouter.patch("/branches/:branchId/customers/:customerId/contacts/:contactId", requireInventoryPermission("crm.customers.manage"), c.updateContactHandler);
crmRouter.post("/branches/:branchId/customers/:customerId/groups/:groupId", requireInventoryPermission("crm.groups.manage"), c.addGroupMemberHandler);
crmRouter.delete("/branches/:branchId/customers/:customerId/groups/:groupId", requireInventoryPermission("crm.groups.manage"), c.removeGroupMemberHandler);

crmRouter.get("/branches/:branchId/leads", requireInventoryPermission("crm.leads.read"), c.leadsHandler);
crmRouter.post("/branches/:branchId/leads", requireInventoryPermission("crm.leads.manage"), c.createLeadHandler);
crmRouter.get("/branches/:branchId/leads/:leadId", requireInventoryPermission("crm.leads.read"), c.getLeadHandler);
crmRouter.patch("/branches/:branchId/leads/:leadId", requireInventoryPermission("crm.leads.manage"), c.updateLeadHandler);
crmRouter.post("/branches/:branchId/leads/:leadId/convert", requireInventoryPermission("crm.leads.convert"), c.convertLeadHandler);

crmRouter.get("/branches/:branchId/opportunities", requireInventoryPermission("crm.opportunities.read"), c.opportunitiesHandler);
crmRouter.post("/branches/:branchId/opportunities", requireInventoryPermission("crm.opportunities.manage"), c.createOpportunityHandler);
crmRouter.get("/branches/:branchId/opportunities/:opportunityId", requireInventoryPermission("crm.opportunities.read"), c.getOpportunityHandler);
crmRouter.patch("/branches/:branchId/opportunities/:opportunityId", requireInventoryPermission("crm.opportunities.manage"), c.updateOpportunityHandler);

crmRouter.get("/branches/:branchId/activities", requireInventoryPermission("crm.activities.read"), c.activitiesHandler);
crmRouter.post("/branches/:branchId/activities", requireInventoryPermission("crm.activities.manage"), c.createActivityHandler);
crmRouter.get("/branches/:branchId/tasks", requireInventoryPermission("crm.tasks.read"), c.tasksHandler);
crmRouter.post("/branches/:branchId/tasks", requireInventoryPermission("crm.tasks.manage"), c.createTaskHandler);
crmRouter.patch("/branches/:branchId/tasks/:taskId", requireInventoryPermission("crm.tasks.manage"), c.updateTaskHandler);

crmRouter.get("/branches/:branchId/quotes", requireInventoryPermission("crm.quotes.read"), c.quotesHandler);
crmRouter.post("/branches/:branchId/quotes", requireInventoryPermission("crm.quotes.manage"), c.createQuoteHandler);
crmRouter.get("/branches/:branchId/quotes/:quoteId", requireInventoryPermission("crm.quotes.read"), c.getQuoteHandler);
crmRouter.patch("/branches/:branchId/quotes/:quoteId/status", requireInventoryPermission("crm.quotes.manage"), c.updateQuoteStatusHandler);

crmRouter.post("/branches/:branchId/quotes/:quoteId/convert-to-invoice",requireInventoryPermission("crm.quotes.manage"),c.convertQuoteToInvoiceHandler);
