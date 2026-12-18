import { z } from "zod";
const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (max = 500) => z.string().trim().max(max).optional().nullable();
const amount = z.number().finite().min(0).max(999999999999);
export const departmentSchema = z.object({ code:z.string().trim().min(2).max(30), name:z.string().trim().min(2).max(120), description:text(2000) });
export const jobTitleSchema = z.object({ code:z.string().trim().min(2).max(30), title:z.string().trim().min(2).max(140), description:text(2000) });
export const employeeSchema = z.object({
  branchId:uuid, employeeNumber:z.string().trim().min(1).max(50), userId:uuid.optional().nullable(),
  departmentId:uuid.optional().nullable(), jobTitleId:uuid.optional().nullable(),
  firstName:z.string().trim().min(1).max(100), lastName:z.string().trim().min(1).max(100),
  email:z.string().trim().email().max(255).optional().nullable(), phone:text(40),
  employmentType:z.enum(["permanent","contract","temporary","casual","intern"]).default("permanent"),
  hireDate:date, emergencyContactName:text(180), emergencyContactPhone:text(40), notes:text(5000),
});
export const employeeUpdateSchema = employeeSchema.omit({branchId:true,employeeNumber:true,hireDate:true}).extend({
  employmentStatus:z.enum(["active","on_leave","suspended","terminated"]).optional(),
  terminationDate:date.optional().nullable(),
});
export const contractSchema = z.object({
  contractType:z.enum(["permanent","fixed_term","casual","internship"]),startDate:date,endDate:date.optional().nullable(),
  basicSalary:amount,currency:z.string().trim().length(3).transform(v=>v.toUpperCase()),
  payFrequency:z.enum(["monthly","weekly","biweekly"]).default("monthly"),notes:text(3000),
});
export const payComponentSchema = z.object({code:z.string().trim().min(2).max(30),name:z.string().trim().min(2).max(120),componentType:z.enum(["earning","deduction"]),isTaxable:z.boolean().default(false)});
export const employeeComponentSchema = z.object({componentId:uuid,amount, effectiveFrom:date,effectiveTo:date.optional().nullable()});
export const attendanceSchema = z.object({employeeId:uuid,workDate:date,status:z.enum(["present","late","absent","half_day","remote"]).default("present"),clockIn:z.string().datetime().optional().nullable(),clockOut:z.string().datetime().optional().nullable(),notes:text(2000)});
export const clockSchema = z.object({employeeId:uuid,workDate:date});
export const leaveTypeSchema = z.object({code:z.string().trim().min(2).max(30),name:z.string().trim().min(2).max(100),annualAllowance:amount,isPaid:z.boolean().default(true),requiresApproval:z.boolean().default(true)});
export const leaveRequestSchema = z.object({employeeId:uuid,leaveTypeId:uuid,startDate:date,endDate:date,daysRequested:z.number().finite().positive().max(366),reason:text(2000)}).refine(v=>v.endDate>=v.startDate,{message:"End date must not be before start date."});
export const leaveDecisionSchema = z.object({decision:z.enum(["approve","reject"]),reason:text(500)});
export const leaveBalanceSchema = z.object({employeeId:uuid,leaveTypeId:uuid,leaveYear:z.number().int().min(2000).max(2200),allocatedDays:amount});
export const shiftSchema = z.object({branchId:uuid,code:z.string().trim().min(2).max(30),name:z.string().trim().min(2).max(120),startTime:z.string().regex(/^\d{2}:\d{2}$/),endTime:z.string().regex(/^\d{2}:\d{2}$/),breakMinutes:z.number().int().min(0).max(600).default(0)});
export const shiftAssignmentSchema = z.object({employeeId:uuid,shiftId:uuid,workDate:date});
export const payrollRunSchema = z.object({branchId:uuid,periodStart:date,periodEnd:date,paymentDate:date,currency:z.string().trim().length(3).transform(v=>v.toUpperCase())}).refine(v=>v.periodEnd>=v.periodStart,{message:"Invalid payroll period."});
export const listSchema = z.object({q:z.string().trim().max(120).optional(),status:z.string().trim().max(30).optional(),from:date.optional(),to:date.optional(),page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)}).refine(v=>!v.from||!v.to||v.to>=v.from,{message:"Invalid date range."});
export const uuidSchema=uuid;
