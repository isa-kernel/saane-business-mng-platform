import type { Request, Response } from "express";
import * as s from "./crm.schemas";
import * as service from "./crm.service";

function context(req:Request):service.CrmContext|null {
  if(!req.auth?.userId||!req.organization?.id)return null;
  return {organizationId:req.organization.id,userId:req.auth.userId,defaultCurrency:req.organization.defaultCurrency,ipAddress:req.ip??null,userAgent:req.get("user-agent")??null};
}
function id(req:Request,res:Response,key:string){
  const value=req.params[key];
  if(typeof value!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)){
    res.status(400).json({success:false,error:{code:"INVALID_ID",message:`A valid ${key} is required.`}});return null;
  }
  return value;
}
function fail(res:Response,error:unknown){
  if(error instanceof service.CrmError){res.status(error.statusCode).json({success:false,error:{code:error.code,message:error.message}});return;}
  if(typeof error==="object"&&error!==null&&"code" in error&&error.code==="23505"){res.status(409).json({success:false,error:{code:"CRM_CONFLICT",message:"This CRM record conflicts with an existing record."}});return;}
  console.error("CRM operation failed:",error);
  res.status(500).json({success:false,error:{code:"INTERNAL_SERVER_ERROR",message:"An unexpected CRM error occurred."}});
}
function invalid(res:Response,message:string,issues:unknown){res.status(400).json({success:false,error:{code:"VALIDATION_ERROR",message,details:issues}});}
function run(res:Response,fn:()=>Promise<unknown>,status=200){
  void fn().then(data=>res.status(status).json({success:true,data})).catch(error=>fail(res,error));
}
function parsed<T>(res:Response,schema:{safeParse:(v:unknown)=>any},value:unknown,message:string):T|null{
  const p=schema.safeParse(value);if(!p.success){invalid(res,message,p.error.issues);return null;}return p.data as T;
}
export function setupHandler(req:Request,res:Response){const c=context(req);if(!c)return;run(res,()=>service.setupCrm(c),201);}
export function dashboardHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;run(res,()=>service.getCrmDashboard(c.organizationId,branchId));}
export function reportsHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;run(res,()=>service.getCrmReports(c.organizationId,branchId));}

export function customersHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.listSchema,req.query,"Provide valid customer filters.");if(!p)return;run(res,()=>service.listCustomers(c.organizationId,branchId,p));}
export function createCustomerHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.customerSchema,req.body,"Provide valid customer details.");if(!p)return;run(res,()=>service.createCustomer(c,branchId,p),201);}
export function getCustomerHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),customerId=id(req,res,"customerId");if(!c||!branchId||!customerId)return;run(res,()=>service.getCustomer(c,branchId,customerId));}
export function updateCustomerHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),customerId=id(req,res,"customerId");if(!c||!branchId||!customerId)return;const p=parsed<any>(res,s.customerUpdateSchema,req.body,"Provide valid customer updates.");if(!p)return;run(res,()=>service.updateCustomer(c,branchId,customerId,p));}
export function contactsHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),customerId=id(req,res,"customerId");if(!c||!branchId||!customerId)return;run(res,()=>service.listContacts(c.organizationId,branchId,customerId));}
export function createContactHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),customerId=id(req,res,"customerId");if(!c||!branchId||!customerId)return;const p=parsed<any>(res,s.contactSchema,req.body,"Provide valid contact details.");if(!p)return;run(res,()=>service.addContact(c,branchId,customerId,p),201);}
export function updateContactHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),customerId=id(req,res,"customerId"),contactId=id(req,res,"contactId");if(!c||!branchId||!customerId||!contactId)return;const p=parsed<any>(res,s.contactUpdateSchema,req.body,"Provide valid contact updates.");if(!p)return;run(res,()=>service.updateContact(c,branchId,customerId,contactId,p));}
export function groupsHandler(req:Request,res:Response){const c=context(req);if(!c)return;run(res,()=>service.listGroups(c.organizationId));}
export function createGroupHandler(req:Request,res:Response){const c=context(req);if(!c)return;const p=parsed<any>(res,s.groupSchema,req.body,"Provide valid customer group details.");if(!p)return;run(res,()=>service.createGroup(c,p),201);}
export function addGroupMemberHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),groupId=id(req,res,"groupId"),customerId=id(req,res,"customerId");if(!c||!branchId||!groupId||!customerId)return;run(res,()=>service.addCustomerToGroup(c,groupId,customerId,branchId),201);}
export function removeGroupMemberHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),groupId=id(req,res,"groupId"),customerId=id(req,res,"customerId");if(!c||!branchId||!groupId||!customerId)return;run(res,()=>service.removeCustomerFromGroup(c,groupId,customerId,branchId));}

export function leadsHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.listSchema,req.query,"Provide valid lead filters.");if(!p)return;run(res,()=>service.listLeads(c.organizationId,branchId,p));}
export function createLeadHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.leadSchema,req.body,"Provide valid lead details.");if(!p)return;run(res,()=>service.createLead(c,branchId,p),201);}
export function updateLeadHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),leadId=id(req,res,"leadId");if(!c||!branchId||!leadId)return;const p=parsed<any>(res,s.leadUpdateSchema,req.body,"Provide valid lead updates.");if(!p)return;run(res,()=>service.updateLead(c,branchId,leadId,p));}
export function getLeadHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),leadId=id(req,res,"leadId");if(!c||!branchId||!leadId)return;run(res,()=>service.getLead(c,branchId,leadId));}
export function convertLeadHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),leadId=id(req,res,"leadId");if(!c||!branchId||!leadId)return;const p=parsed<any>(res,s.convertLeadSchema,req.body,"Provide valid lead conversion details.");if(!p)return;run(res,()=>service.convertLead(c,branchId,leadId,p),201);}

export function pipelinesHandler(req:Request,res:Response){const c=context(req);if(!c)return;run(res,()=>service.listPipelines(c.organizationId));}
export function createPipelineHandler(req:Request,res:Response){const c=context(req);if(!c)return;const p=parsed<any>(res,s.pipelineSchema,req.body,"Provide valid pipeline details.");if(!p)return;run(res,()=>service.createPipeline(c,p),201);}
export function createStageHandler(req:Request,res:Response){const c=context(req),pipelineId=id(req,res,"pipelineId");if(!c||!pipelineId)return;const p=parsed<any>(res,s.stageSchema,req.body,"Provide valid pipeline stage details.");if(!p)return;run(res,()=>service.createStage(c,pipelineId,p),201);}
export function opportunitiesHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.listSchema,req.query,"Provide valid opportunity filters.");if(!p)return;run(res,()=>service.listOpportunities(c.organizationId,branchId,p));}
export function createOpportunityHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.opportunitySchema,req.body,"Provide valid opportunity details.");if(!p)return;run(res,()=>service.createOpportunity(c,branchId,p),201);}
export function getOpportunityHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),opportunityId=id(req,res,"opportunityId");if(!c||!branchId||!opportunityId)return;run(res,()=>service.getOpportunity(c,branchId,opportunityId));}
export function updateOpportunityHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),opportunityId=id(req,res,"opportunityId");if(!c||!branchId||!opportunityId)return;const p=parsed<any>(res,s.opportunityUpdateSchema,req.body,"Provide valid opportunity updates.");if(!p)return;run(res,()=>service.updateOpportunity(c,branchId,opportunityId,p));}

export function activitiesHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.activityListSchema,req.query,"Provide valid activity filters.");if(!p)return;run(res,()=>service.listActivities(c.organizationId,branchId,p));}
export function createActivityHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.activitySchema,req.body,"Provide valid activity details.");if(!p)return;run(res,()=>service.createActivity(c,branchId,p),201);}
export function tasksHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.listSchema,req.query,"Provide valid task filters.");if(!p)return;run(res,()=>service.listTasks(c.organizationId,branchId,p));}
export function createTaskHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.taskSchema,req.body,"Provide valid task details.");if(!p)return;run(res,()=>service.createTask(c,branchId,p),201);}
export function updateTaskHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),taskId=id(req,res,"taskId");if(!c||!branchId||!taskId)return;const p=parsed<any>(res,s.taskUpdateSchema,req.body,"Provide valid task updates.");if(!p)return;run(res,()=>service.updateTask(c,branchId,taskId,p));}

export function quotesHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.listSchema,req.query,"Provide valid quote filters.");if(!p)return;run(res,()=>service.listQuotes(c.organizationId,branchId,p));}
export function createQuoteHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId");if(!c||!branchId)return;const p=parsed<any>(res,s.quoteSchema,req.body,"Provide valid quotation details.");if(!p)return;run(res,()=>service.createQuote(c,branchId,p),201);}
export function getQuoteHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),quoteId=id(req,res,"quoteId");if(!c||!branchId||!quoteId)return;run(res,()=>service.getQuote(c.organizationId,branchId,quoteId));}
export function updateQuoteStatusHandler(req:Request,res:Response){const c=context(req),branchId=id(req,res,"branchId"),quoteId=id(req,res,"quoteId");if(!c||!branchId||!quoteId)return;const p=parsed<any>(res,s.quoteStatusSchema,req.body,"Provide a valid quotation status.");if(!p)return;run(res,()=>service.updateQuoteStatus(c,branchId,quoteId,p.status));}

export function convertQuoteToInvoiceHandler(req:Request,res:Response){
 const c=context(req),branchId=id(req,res,"branchId"),quoteId=id(req,res,"quoteId");
 if(!c||!branchId||!quoteId)return;
 run(res,()=>service.convertAcceptedQuoteToInvoice(c,branchId,quoteId),201);
}
