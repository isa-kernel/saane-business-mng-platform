import { and, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "../../db/client";
import {
  auditLogs, modules, branches, organizations, hrDepartments, hrJobTitles, hrEmployees,
  hrEmploymentContracts, hrPayComponents, hrEmployeePayComponents, hrShifts, hrShiftAssignments,
  hrAttendance, hrLeaveTypes, hrLeaveBalances, hrLeaveRequests, hrPayrollRuns, hrPayrollRunLines,
  hrPayrollLineComponents,
} from "../../db/schema";

export class HrError extends Error {
  constructor(message:string, public readonly statusCode:number, public readonly code:string){super(message);this.name="HrError";}
}
export interface HrContext { organizationId:string; userId:string; ipAddress:string|null; userAgent:string|null; }
const num=(v:any)=>Number(v??0);
const round=(v:number)=>Number(v.toFixed(2));
function periodBasicPay(rate:number,frequency:string,start:string,end:string){
 const startDate=new Date(`${start}T00:00:00Z`),endDate=new Date(`${end}T00:00:00Z`);
 const days=Math.floor((endDate.getTime()-startDate.getTime())/86400000)+1;
 if(frequency==="weekly")return round(rate*days/7);
 if(frequency==="biweekly")return round(rate*days/14);
 let total=0;
 const cursor=new Date(startDate);
 while(cursor<=endDate){
  const year=cursor.getUTCFullYear(),month=cursor.getUTCMonth();
  const monthEnd=new Date(Date.UTC(year,month+1,0));
  const segmentEnd=monthEnd<endDate?monthEnd:endDate;
  const segmentDays=Math.floor((segmentEnd.getTime()-cursor.getTime())/86400000)+1;
  const daysInMonth=monthEnd.getUTCDate();
  total+=rate*segmentDays/daysInMonth;
  cursor.setUTCDate(cursor.getUTCDate()+segmentDays);
 }
 return round(total);
}
const doc=(prefix:string)=>`${prefix}-${new Date().toISOString().slice(0,10).replaceAll("-","")}-${randomUUID().slice(0,8).toUpperCase()}`;
async function audit(tx:any,c:HrContext,action:string,type:string,id:string,values:unknown,branchId?:string){
 const [m]=await tx.select({id:modules.id}).from(modules).where(eq(modules.key,"hr")).limit(1);
 await tx.insert(auditLogs).values({organizationId:c.organizationId,userId:c.userId,branchId:branchId??null,moduleId:m?.id??null,action,entityType:type,entityId:id,newValues:values as object,metadata:{source:"hr"},outcome:"success",ipAddress:c.ipAddress,userAgent:c.userAgent});
}
async function branchCheck(tx:any,org:string,id:string){
 const [b]=await tx.select({id:branches.id}).from(branches).where(and(eq(branches.id,id),eq(branches.organizationId,org),eq(branches.status,"active"))).limit(1);
 if(!b)throw new HrError("Active branch not found.",404,"BRANCH_NOT_FOUND");
}
async function employeeCheck(tx:any,org:string,id:string){
 const [e]=await tx.select().from(hrEmployees).where(and(eq(hrEmployees.organizationId,org),eq(hrEmployees.id,id))).limit(1);
 if(!e)throw new HrError("Employee not found.",404,"EMPLOYEE_NOT_FOUND");return e;
}
export async function createDepartment(c:HrContext,input:any){
 return db.transaction(async tx=>{const [r]=await tx.insert(hrDepartments).values({organizationId:c.organizationId,...input}).returning();await audit(tx,c,"hr.department.created","hr_department",r.id,r);return r;});
}
export async function listDepartments(org:string){return db.select().from(hrDepartments).where(eq(hrDepartments.organizationId,org)).orderBy(hrDepartments.name);}
export async function createJobTitle(c:HrContext,input:any){
 return db.transaction(async tx=>{const [r]=await tx.insert(hrJobTitles).values({organizationId:c.organizationId,...input}).returning();await audit(tx,c,"hr.job_title.created","hr_job_title",r.id,r);return r;});
}
export async function listJobTitles(org:string){return db.select().from(hrJobTitles).where(eq(hrJobTitles.organizationId,org)).orderBy(hrJobTitles.title);}
export async function createEmployee(c:HrContext,input:any){
 return db.transaction(async tx=>{
  await branchCheck(tx,c.organizationId,input.branchId);
  if(input.departmentId){const [d]=await tx.select({id:hrDepartments.id}).from(hrDepartments).where(and(eq(hrDepartments.organizationId,c.organizationId),eq(hrDepartments.id,input.departmentId),eq(hrDepartments.isActive,true))).limit(1);if(!d)throw new HrError("Department not found or inactive.",404,"DEPARTMENT_NOT_FOUND");}
  if(input.jobTitleId){const [j]=await tx.select({id:hrJobTitles.id}).from(hrJobTitles).where(and(eq(hrJobTitles.organizationId,c.organizationId),eq(hrJobTitles.id,input.jobTitleId),eq(hrJobTitles.isActive,true))).limit(1);if(!j)throw new HrError("Job title not found or inactive.",404,"JOB_TITLE_NOT_FOUND");}
  const [e]=await tx.insert(hrEmployees).values({organizationId:c.organizationId,...input,createdBy:c.userId}).returning();
  await audit(tx,c,"hr.employee.created","hr_employee",e.id,e,e.branchId);return e;
 });
}
export async function listEmployees(org:string,branch:string|null,filters:any){
 const where=and(eq(hrEmployees.organizationId,org),branch?eq(hrEmployees.branchId,branch):undefined,filters.status?eq(hrEmployees.employmentStatus,filters.status):undefined,filters.q?or(ilike(hrEmployees.employeeNumber,`%${filters.q}%`),ilike(hrEmployees.firstName,`%${filters.q}%`),ilike(hrEmployees.lastName,`%${filters.q}%`),ilike(hrEmployees.email,`%${filters.q}%`)):undefined);
 const [items,total]=await Promise.all([db.select().from(hrEmployees).where(where).orderBy(desc(hrEmployees.createdAt)).limit(filters.limit).offset((filters.page-1)*filters.limit),db.select({count:sql<number>`count(*)::int`}).from(hrEmployees).where(where)]);
 return {items,total:total[0]?.count??0,page:filters.page,limit:filters.limit};
}
export async function updateEmployee(c:HrContext,id:string,input:any){
 return db.transaction(async tx=>{const old=await employeeCheck(tx,c.organizationId,id);const [e]=await tx.update(hrEmployees).set({...input,updatedAt:new Date()}).where(and(eq(hrEmployees.id,id),eq(hrEmployees.organizationId,c.organizationId))).returning();await audit(tx,c,"hr.employee.updated","hr_employee",id,{before:old,after:e},e.branchId);return e;});
}
export async function createContract(c:HrContext,id:string,input:any){
 return db.transaction(async tx=>{const e=await employeeCheck(tx,c.organizationId,id);if(input.endDate&&input.endDate<input.startDate)throw new HrError("Contract end date must not precede start date.",400,"INVALID_CONTRACT_DATES");const [r]=await tx.insert(hrEmploymentContracts).values({organizationId:c.organizationId,employeeId:id,...input,createdBy:c.userId,status:"active"}).returning();await audit(tx,c,"hr.contract.created","hr_employment_contract",r.id,r,e.branchId);return r;});
}
export async function contracts(org:string,id:string){return db.select().from(hrEmploymentContracts).where(and(eq(hrEmploymentContracts.organizationId,org),eq(hrEmploymentContracts.employeeId,id))).orderBy(desc(hrEmploymentContracts.startDate));}
export async function createPayComponent(c:HrContext,input:any){
 return db.transaction(async tx=>{const [r]=await tx.insert(hrPayComponents).values({organizationId:c.organizationId,...input}).returning();await audit(tx,c,"hr.pay_component.created","hr_pay_component",r.id,r);return r;});
}
export async function listPayComponents(org:string){return db.select().from(hrPayComponents).where(eq(hrPayComponents.organizationId,org)).orderBy(hrPayComponents.name);}
export async function assignPayComponent(c:HrContext,id:string,input:any){
 return db.transaction(async tx=>{const e=await employeeCheck(tx,c.organizationId,id);const [component]=await tx.select().from(hrPayComponents).where(and(eq(hrPayComponents.organizationId,c.organizationId),eq(hrPayComponents.id,input.componentId),eq(hrPayComponents.isActive,true))).limit(1);if(!component)throw new HrError("Pay component not found.",404,"PAY_COMPONENT_NOT_FOUND");const [r]=await tx.insert(hrEmployeePayComponents).values({organizationId:c.organizationId,employeeId:id,...input,createdBy:c.userId}).returning();await audit(tx,c,"hr.employee_pay_component.assigned","hr_employee_pay_component",r.id,r,e.branchId);return r;});
}
export async function createShift(c:HrContext,input:any){
 return db.transaction(async tx=>{await branchCheck(tx,c.organizationId,input.branchId);const [r]=await tx.insert(hrShifts).values({organizationId:c.organizationId,...input}).returning();await audit(tx,c,"hr.shift.created","hr_shift",r.id,r,r.branchId);return r;});
}
export async function listShifts(org:string,branch:string){return db.select().from(hrShifts).where(and(eq(hrShifts.organizationId,org),eq(hrShifts.branchId,branch))).orderBy(hrShifts.name);}
export async function assignShift(c:HrContext,branch:string,input:any){
 return db.transaction(async tx=>{await branchCheck(tx,c.organizationId,branch);const e=await employeeCheck(tx,c.organizationId,input.employeeId);if(e.branchId!==branch||e.employmentStatus!=="active")throw new HrError("Employee must be active and assigned to this branch.",400,"EMPLOYEE_BRANCH_MISMATCH");const [shift]=await tx.select({id:hrShifts.id}).from(hrShifts).where(and(eq(hrShifts.organizationId,c.organizationId),eq(hrShifts.id,input.shiftId),eq(hrShifts.branchId,branch),eq(hrShifts.isActive,true))).limit(1);if(!shift)throw new HrError("Active shift not found in this branch.",404,"SHIFT_NOT_FOUND");const [r]=await tx.insert(hrShiftAssignments).values({organizationId:c.organizationId,branchId:branch,...input,assignedBy:c.userId}).returning();await audit(tx,c,"hr.shift.assigned","hr_shift_assignment",r.id,r,branch);return r;});
}
export async function recordAttendance(c:HrContext,branch:string,input:any){
 return db.transaction(async tx=>{await branchCheck(tx,c.organizationId,branch);const e=await employeeCheck(tx,c.organizationId,input.employeeId);if(e.branchId!==branch)throw new HrError("Employee does not belong to this branch.",400,"EMPLOYEE_BRANCH_MISMATCH");if(input.clockIn&&input.clockOut&&new Date(input.clockOut)<new Date(input.clockIn))throw new HrError("Clock-out cannot precede clock-in.",400,"INVALID_ATTENDANCE_TIME");const [old]=await tx.select().from(hrAttendance).where(and(eq(hrAttendance.organizationId,c.organizationId),eq(hrAttendance.employeeId,input.employeeId),eq(hrAttendance.workDate,input.workDate))).limit(1);let r;if(old){[r]=await tx.update(hrAttendance).set({...input,branchId:branch,recordedBy:c.userId,updatedAt:new Date()}).where(eq(hrAttendance.id,old.id)).returning();}else{[r]=await tx.insert(hrAttendance).values({organizationId:c.organizationId,branchId:branch,...input,recordedBy:c.userId}).returning();}await audit(tx,c,"hr.attendance.recorded","hr_attendance",r.id,r,branch);return r;});
}
export async function attendanceList(org:string,branch:string,filters:any){
 const where=and(eq(hrAttendance.organizationId,org),eq(hrAttendance.branchId,branch),filters.from?gte(hrAttendance.workDate,filters.from):undefined,filters.to?lte(hrAttendance.workDate,filters.to):undefined,filters.status?eq(hrAttendance.status,filters.status):undefined,filters.employeeId?eq(hrAttendance.employeeId,filters.employeeId):undefined);
 return db.select({attendance:hrAttendance,employeeNumber:hrEmployees.employeeNumber,firstName:hrEmployees.firstName,lastName:hrEmployees.lastName}).from(hrAttendance).innerJoin(hrEmployees,eq(hrEmployees.id,hrAttendance.employeeId)).where(where).orderBy(desc(hrAttendance.workDate)).limit(filters.limit).offset((filters.page-1)*filters.limit);
}
export async function clockIn(c:HrContext,branch:string,input:any){
 const [existing]=await db.select({id:hrAttendance.id,clockIn:hrAttendance.clockIn}).from(hrAttendance).where(and(eq(hrAttendance.organizationId,c.organizationId),eq(hrAttendance.branchId,branch),eq(hrAttendance.employeeId,input.employeeId),eq(hrAttendance.workDate,input.workDate))).limit(1);
 if(existing?.clockIn)throw new HrError("Employee is already clocked in for this date.",409,"ALREADY_CLOCKED_IN");
 return recordAttendance(c,branch,{...input,status:"present",clockIn:new Date().toISOString(),clockOut:null});
}
export async function clockOut(c:HrContext,branch:string,input:any){
 return db.transaction(async tx=>{const [old]=await tx.select().from(hrAttendance).where(and(eq(hrAttendance.organizationId,c.organizationId),eq(hrAttendance.branchId,branch),eq(hrAttendance.employeeId,input.employeeId),eq(hrAttendance.workDate,input.workDate))).limit(1);if(!old||!old.clockIn)throw new HrError("No clock-in record exists for this employee and date.",409,"CLOCK_IN_REQUIRED");if(old.clockOut)throw new HrError("Employee is already clocked out.",409,"ALREADY_CLOCKED_OUT");const out=new Date();const [r]=await tx.update(hrAttendance).set({clockOut:out,updatedAt:out}).where(eq(hrAttendance.id,old.id)).returning();await audit(tx,c,"hr.attendance.clocked_out","hr_attendance",r.id,r,branch);return r;});
}
export async function createLeaveType(c:HrContext,input:any){
 return db.transaction(async tx=>{const [r]=await tx.insert(hrLeaveTypes).values({organizationId:c.organizationId,...input}).returning();await audit(tx,c,"hr.leave_type.created","hr_leave_type",r.id,r);return r;});
}
export async function leaveTypes(org:string){return db.select().from(hrLeaveTypes).where(eq(hrLeaveTypes.organizationId,org)).orderBy(hrLeaveTypes.name);}
export async function setLeaveBalance(c:HrContext,input:any){
 return db.transaction(async tx=>{await employeeCheck(tx,c.organizationId,input.employeeId);const [r]=await tx.insert(hrLeaveBalances).values({organizationId:c.organizationId,...input}).onConflictDoUpdate({target:[hrLeaveBalances.organizationId,hrLeaveBalances.employeeId,hrLeaveBalances.leaveTypeId,hrLeaveBalances.leaveYear],set:{allocatedDays:String(input.allocatedDays),updatedAt:new Date()}}).returning();await audit(tx,c,"hr.leave_balance.updated","hr_leave_balance",r.id,r);return r;});
}
export async function leaveBalances(org:string,id:string,year:number){
 await employeeCheckRead(org,id);
 return db.select({balance:hrLeaveBalances,leaveType:hrLeaveTypes.name,isPaid:hrLeaveTypes.isPaid}).from(hrLeaveBalances).innerJoin(hrLeaveTypes,eq(hrLeaveTypes.id,hrLeaveBalances.leaveTypeId)).where(and(eq(hrLeaveBalances.organizationId,org),eq(hrLeaveBalances.employeeId,id),eq(hrLeaveBalances.leaveYear,year)));
}
async function employeeCheckRead(org:string,id:string){const [e]=await db.select({id:hrEmployees.id}).from(hrEmployees).where(and(eq(hrEmployees.organizationId,org),eq(hrEmployees.id,id))).limit(1);if(!e)throw new HrError("Employee not found.",404,"EMPLOYEE_NOT_FOUND");}
export async function requestLeave(c:HrContext,input:any){
 return db.transaction(async tx=>{await employeeCheck(tx,c.organizationId,input.employeeId);const [type]=await tx.select().from(hrLeaveTypes).where(and(eq(hrLeaveTypes.organizationId,c.organizationId),eq(hrLeaveTypes.id,input.leaveTypeId),eq(hrLeaveTypes.isActive,true))).limit(1);if(!type)throw new HrError("Leave type not found.",404,"LEAVE_TYPE_NOT_FOUND");if(input.endDate<input.startDate||input.startDate.slice(0,4)!==input.endDate.slice(0,4))throw new HrError("Leave dates must be valid and remain within one leave year.",400,"INVALID_LEAVE_DATES");const [overlap]=await tx.select({id:hrLeaveRequests.id}).from(hrLeaveRequests).where(and(eq(hrLeaveRequests.organizationId,c.organizationId),eq(hrLeaveRequests.employeeId,input.employeeId),inArray(hrLeaveRequests.status,["pending","approved"]),lte(hrLeaveRequests.startDate,input.endDate),gte(hrLeaveRequests.endDate,input.startDate))).limit(1);if(overlap)throw new HrError("This employee already has a pending or approved leave request overlapping these dates.",409,"OVERLAPPING_LEAVE_REQUEST");const [r]=await tx.insert(hrLeaveRequests).values({organizationId:c.organizationId,...input,status:"pending"}).returning();await audit(tx,c,"hr.leave.requested","hr_leave_request",r.id,r);return r;});
}
export async function listLeaveRequests(org:string,filters:any){
 return db.select({request:hrLeaveRequests,employeeNumber:hrEmployees.employeeNumber,firstName:hrEmployees.firstName,lastName:hrEmployees.lastName,leaveType:hrLeaveTypes.name}).from(hrLeaveRequests).innerJoin(hrEmployees,eq(hrEmployees.id,hrLeaveRequests.employeeId)).innerJoin(hrLeaveTypes,eq(hrLeaveTypes.id,hrLeaveRequests.leaveTypeId)).where(and(eq(hrLeaveRequests.organizationId,org),filters.status?eq(hrLeaveRequests.status,filters.status):undefined,filters.from?gte(hrLeaveRequests.startDate,filters.from):undefined,filters.to?lte(hrLeaveRequests.endDate,filters.to):undefined)).orderBy(desc(hrLeaveRequests.createdAt)).limit(filters.limit).offset((filters.page-1)*filters.limit);
}
export async function decideLeave(c:HrContext,id:string,input:any){
 return db.transaction(async tx=>{const [r]=await tx.select().from(hrLeaveRequests).where(and(eq(hrLeaveRequests.organizationId,c.organizationId),eq(hrLeaveRequests.id,id))).limit(1);if(!r)throw new HrError("Leave request not found.",404,"LEAVE_NOT_FOUND");if(r.status!=="pending")throw new HrError("Only pending leave requests can be decided.",409,"LEAVE_NOT_PENDING");const [requestEmployee]=await tx.select({userId:hrEmployees.userId}).from(hrEmployees).where(and(eq(hrEmployees.organizationId,c.organizationId),eq(hrEmployees.id,r.employeeId))).limit(1);
  if(requestEmployee?.userId===c.userId)throw new HrError("A requester cannot approve their own leave.",403,"SELF_APPROVAL_NOT_ALLOWED");
  if(input.decision==="approve"){const year=Number(r.startDate.slice(0,4));const [balance]=await tx.select().from(hrLeaveBalances).where(and(eq(hrLeaveBalances.organizationId,c.organizationId),eq(hrLeaveBalances.employeeId,r.employeeId),eq(hrLeaveBalances.leaveTypeId,r.leaveTypeId),eq(hrLeaveBalances.leaveYear,year))).limit(1);if(balance){const used=num(balance.usedDays)+num(r.daysRequested);if(used>num(balance.allocatedDays))throw new HrError("Insufficient leave balance.",409,"INSUFFICIENT_LEAVE_BALANCE");await tx.update(hrLeaveBalances).set({usedDays:String(used),updatedAt:new Date()}).where(eq(hrLeaveBalances.id,balance.id));}else{const [type]=await tx.select().from(hrLeaveTypes).where(eq(hrLeaveTypes.id,r.leaveTypeId)).limit(1);if(type&&num(type.annualAllowance)>0)throw new HrError("No leave balance has been configured for this employee.",409,"LEAVE_BALANCE_REQUIRED");}}
  const [updated]=await tx.update(hrLeaveRequests).set({status:input.decision==="approve"?"approved":"rejected",decisionReason:input.reason??null,decidedBy:c.userId,decidedAt:new Date()}).where(eq(hrLeaveRequests.id,id)).returning();await audit(tx,c,"hr.leave.decided","hr_leave_request",id,updated);return updated;
 });
}
export async function createPayrollRun(c:HrContext,input:any){
 return db.transaction(async tx=>{
  await branchCheck(tx,c.organizationId,input.branchId);
  const [org]=await tx.select({currency:organizations.defaultCurrency}).from(organizations).where(eq(organizations.id,c.organizationId)).limit(1);
  const employees=await tx.select().from(hrEmployees).where(and(eq(hrEmployees.organizationId,c.organizationId),eq(hrEmployees.branchId,input.branchId),eq(hrEmployees.employmentStatus,"active")));
  const runNumber=doc("PAY");
  const [run]=await tx.insert(hrPayrollRuns).values({organizationId:c.organizationId,branchId:input.branchId,runNumber,periodStart:input.periodStart,periodEnd:input.periodEnd,paymentDate:input.paymentDate,currency:input.currency||org?.currency||"KES",createdBy:c.userId}).returning();
  let grossTotal=0,deductionTotal=0,netTotal=0,count=0;
  for(const e of employees){
   const [contract]=await tx.select().from(hrEmploymentContracts).where(and(eq(hrEmploymentContracts.organizationId,c.organizationId),eq(hrEmploymentContracts.employeeId,e.id),eq(hrEmploymentContracts.status,"active"),lte(hrEmploymentContracts.startDate,input.periodEnd),or(sql`${hrEmploymentContracts.endDate} is null`,gte(hrEmploymentContracts.endDate,input.periodStart)))).orderBy(desc(hrEmploymentContracts.startDate)).limit(1);
   if(!contract)continue;
   const comps=await tx.select({assignment:hrEmployeePayComponents,component:hrPayComponents}).from(hrEmployeePayComponents).innerJoin(hrPayComponents,eq(hrPayComponents.id,hrEmployeePayComponents.componentId)).where(and(eq(hrEmployeePayComponents.organizationId,c.organizationId),eq(hrEmployeePayComponents.employeeId,e.id),eq(hrEmployeePayComponents.isActive,true),eq(hrPayComponents.isActive,true),lte(hrEmployeePayComponents.effectiveFrom,input.periodEnd),or(sql`${hrEmployeePayComponents.effectiveTo} is null`,gte(hrEmployeePayComponents.effectiveTo,input.periodStart))));
   const earnings=comps.filter(x=>x.component.componentType==="earning").reduce((a,x)=>a+num(x.assignment.amount),0);
   const deductions=comps.filter(x=>x.component.componentType==="deduction").reduce((a,x)=>a+num(x.assignment.amount),0);
   if(contract.currency!==input.currency)throw new HrError(`Contract currency for ${e.employeeNumber} does not match the payroll run currency.`,409,"PAYROLL_CURRENCY_MISMATCH");
   const basic=periodBasicPay(num(contract.basicSalary),contract.payFrequency,input.periodStart,input.periodEnd);const gross=round(basic+earnings);const net=round(gross-deductions);
   if(net<0)throw new HrError(`Payroll deductions exceed gross pay for ${e.employeeNumber}.`,409,"NEGATIVE_NET_PAY");
   const [line]=await tx.insert(hrPayrollRunLines).values({organizationId:c.organizationId,payrollRunId:run.id,employeeId:e.id,employeeNumber:e.employeeNumber,employeeName:`${e.firstName} ${e.lastName}`,currency:contract.currency,basicPay:String(basic),earningsTotal:String(earnings),deductionsTotal:String(deductions),grossPay:String(gross),netPay:String(net)}).returning();
   if(comps.length)await tx.insert(hrPayrollLineComponents).values(comps.map(x=>({organizationId:c.organizationId,payrollRunLineId:line.id,componentId:x.component.id,componentName:x.component.name,componentType:x.component.componentType,amount:String(x.assignment.amount)})));
   count++;grossTotal+=gross;deductionTotal+=deductions;netTotal+=net;
  }
  const [updated]=await tx.update(hrPayrollRuns).set({employeeCount:count,grossTotal:String(round(grossTotal)),deductionTotal:String(round(deductionTotal)),netTotal:String(round(netTotal))}).where(eq(hrPayrollRuns.id,run.id)).returning();
  await audit(tx,c,"hr.payroll.created","hr_payroll_run",run.id,updated,input.branchId);return updated;
 });
}
export async function payrollRuns(org:string,branch:string,filters:any){
 return db.select().from(hrPayrollRuns).where(and(eq(hrPayrollRuns.organizationId,org),eq(hrPayrollRuns.branchId,branch),filters.status?eq(hrPayrollRuns.status,filters.status):undefined,filters.from?gte(hrPayrollRuns.periodStart,filters.from):undefined,filters.to?lte(hrPayrollRuns.periodEnd,filters.to):undefined)).orderBy(desc(hrPayrollRuns.createdAt)).limit(filters.limit).offset((filters.page-1)*filters.limit);
}
export async function payrollDetails(org:string,branch:string,id:string){
 const [run]=await db.select().from(hrPayrollRuns).where(and(eq(hrPayrollRuns.organizationId,org),eq(hrPayrollRuns.branchId,branch),eq(hrPayrollRuns.id,id))).limit(1);if(!run)throw new HrError("Payroll run not found.",404,"PAYROLL_NOT_FOUND");
 const lines=await db.select().from(hrPayrollRunLines).where(and(eq(hrPayrollRunLines.organizationId,org),eq(hrPayrollRunLines.payrollRunId,id)));
 const lineIds=lines.map(x=>x.id);const components=lineIds.length?await db.select().from(hrPayrollLineComponents).where(and(eq(hrPayrollLineComponents.organizationId,org),inArray(hrPayrollLineComponents.payrollRunLineId,lineIds))):[];
 return {run,lines:lines.map(line=>({...line,components:components.filter(x=>x.payrollRunLineId===line.id)}))};
}
export async function payrollAction(c:HrContext,branch:string,id:string,action:"submit"|"approve"|"pay"|"cancel"){
 return db.transaction(async tx=>{const [r]=await tx.select().from(hrPayrollRuns).where(and(eq(hrPayrollRuns.organizationId,c.organizationId),eq(hrPayrollRuns.branchId,branch),eq(hrPayrollRuns.id,id))).limit(1);if(!r)throw new HrError("Payroll run not found.",404,"PAYROLL_NOT_FOUND");
  const allowed:any={submit:["draft"],approve:["submitted"],pay:["approved"],cancel:["draft","submitted"]};if(!allowed[action].includes(r.status))throw new HrError(`Cannot ${action} payroll in ${r.status} status.`,409,"INVALID_PAYROLL_TRANSITION");if(action==="approve"&&r.createdBy===c.userId)throw new HrError("The payroll creator cannot approve their own payroll.",403,"SELF_APPROVAL_NOT_ALLOWED");
  const status:any={submit:"submitted",approve:"approved",pay:"paid",cancel:"cancelled"}[action];const patch:any={status};if(action==="approve"){patch.approvedBy=c.userId;patch.approvedAt=new Date();}if(action==="pay"){patch.paidBy=c.userId;patch.paidAt=new Date();}
  const [updated]=await tx.update(hrPayrollRuns).set(patch).where(eq(hrPayrollRuns.id,id)).returning();await audit(tx,c,`hr.payroll.${action}`,"hr_payroll_run",id,updated,branch);return updated;
 });
}
export async function dashboard(org:string,branch:string){
 const [employees]=await db.select({count:sql<number>`count(*)::int`}).from(hrEmployees).where(and(eq(hrEmployees.organizationId,org),eq(hrEmployees.branchId,branch),eq(hrEmployees.employmentStatus,"active")));
 const [pendingLeave]=await db.select({count:sql<number>`count(*)::int`}).from(hrLeaveRequests).innerJoin(hrEmployees,eq(hrEmployees.id,hrLeaveRequests.employeeId)).where(and(eq(hrLeaveRequests.organizationId,org),eq(hrEmployees.branchId,branch),eq(hrLeaveRequests.status,"pending")));
 const [pendingPayroll]=await db.select({count:sql<number>`count(*)::int`}).from(hrPayrollRuns).where(and(eq(hrPayrollRuns.organizationId,org),eq(hrPayrollRuns.branchId,branch),inArray(hrPayrollRuns.status,["draft","submitted","approved"])));
 return {activeEmployees:employees?.count??0,pendingLeaveRequests:pendingLeave?.count??0,openPayrollRuns:pendingPayroll?.count??0};
}
export async function reports(org:string,branch:string,from:string,to:string){
 const attendance=await db.select({status:hrAttendance.status,count:sql<number>`count(*)::int`}).from(hrAttendance).where(and(eq(hrAttendance.organizationId,org),eq(hrAttendance.branchId,branch),gte(hrAttendance.workDate,from),lte(hrAttendance.workDate,to))).groupBy(hrAttendance.status);
 const payroll=await db.select({currency:hrPayrollRuns.currency,gross:sql<string>`coalesce(sum(${hrPayrollRuns.grossTotal}),0)::text`,deductions:sql<string>`coalesce(sum(${hrPayrollRuns.deductionTotal}),0)::text`,net:sql<string>`coalesce(sum(${hrPayrollRuns.netTotal}),0)::text`}).from(hrPayrollRuns).where(and(eq(hrPayrollRuns.organizationId,org),eq(hrPayrollRuns.branchId,branch),eq(hrPayrollRuns.status,"paid"),gte(hrPayrollRuns.periodStart,from),lte(hrPayrollRuns.periodEnd,to))).groupBy(hrPayrollRuns.currency);
 return {attendance,payroll};
}
