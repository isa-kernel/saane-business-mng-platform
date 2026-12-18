import { z } from "zod";
const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.number().finite().min(0).max(999999999999);
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const customerSchema = z.object({
  customerType: z.enum(["individual","business"]).default("individual"),
  name: z.string().trim().min(2).max(180),
  legalName: optionalText(255), email: z.string().trim().email().max(255).nullable().optional(),
  phone: optionalText(40), website: optionalText(255), taxNumber: optionalText(80),
  source: optionalText(80), notes: optionalText(5000), assignedTo: uuid.nullable().optional(),
});
export const customerUpdateSchema = customerSchema.partial().extend({ status: z.enum(["active","inactive"]).optional() });
export const contactSchema = z.object({
  name: z.string().trim().min(2).max(180), jobTitle: optionalText(120),
  email: z.string().trim().email().max(255).nullable().optional(), phone: optionalText(40),
  isPrimary: z.boolean().default(false), notes: optionalText(3000),
});
export const groupSchema = z.object({ name: z.string().trim().min(2).max(100), description: optionalText(2000) });
export const leadSchema = z.object({
  companyName: optionalText(180), contactName: z.string().trim().min(2).max(180),
  email: z.string().trim().email().max(255).nullable().optional(), phone: optionalText(40),
  source: optionalText(80), rating: z.enum(["cold","warm","hot"]).default("warm"),
  estimatedValue: money.default(0), currency: z.string().trim().length(3).transform(v=>v.toUpperCase()),
  assignedTo: uuid.nullable().optional(), notes: optionalText(5000),
});
export const leadUpdateSchema = z.object({
  companyName: optionalText(180), contactName: z.string().trim().min(2).max(180).optional(),
  email: z.string().trim().email().max(255).nullable().optional(), phone: optionalText(40),
  source: optionalText(80), rating: z.enum(["cold","warm","hot"]).optional(),
  estimatedValue: money.optional(), assignedTo: uuid.nullable().optional(), notes: optionalText(5000),
  status: z.enum(["new","contacted","qualified","unqualified"]).optional(),
});
export const convertLeadSchema = z.object({
  customerType: z.enum(["individual","business"]).default("individual"),
  customerName: z.string().trim().min(2).max(180).optional(),
});
export const pipelineSchema = z.object({ name: z.string().trim().min(2).max(120), description: optionalText(2000), isDefault: z.boolean().default(false) });
export const stageSchema = z.object({ name: z.string().trim().min(2).max(100), sortOrder: z.number().int().min(0).max(1000), probability: z.number().int().min(0).max(100).default(0), isWon: z.boolean().default(false), isLost: z.boolean().default(false) }).refine(v=>!(v.isWon&&v.isLost));
export const opportunitySchema = z.object({
  name: z.string().trim().min(2).max(180), customerId: uuid.nullable().optional(),
  leadId: uuid.nullable().optional(), pipelineId: uuid, stageId: uuid,
  amount: money.default(0), currency: z.string().trim().length(3).transform(v=>v.toUpperCase()),
  expectedCloseDate: date.nullable().optional(), assignedTo: uuid.nullable().optional(),
  description: optionalText(5000),
}).refine(v=>!!v.customerId || !!v.leadId,{message:"An opportunity must be linked to a customer or lead."});
export const opportunityUpdateSchema = z.object({
  name: z.string().trim().min(2).max(180).optional(), stageId: uuid.optional(), amount: money.optional(),
  expectedCloseDate: date.nullable().optional(), assignedTo: uuid.nullable().optional(),
  description: optionalText(5000), status: z.enum(["open","won","lost"]).optional(),
});
export const activitySchema = z.object({
  customerId: uuid.nullable().optional(), leadId: uuid.nullable().optional(), opportunityId: uuid.nullable().optional(),
  activityType: z.enum(["call","email","meeting","note","message"]), subject: z.string().trim().min(2).max(180),
  description: optionalText(5000), activityAt: z.string().datetime(), assignedTo: uuid.nullable().optional(),
}).refine(v=>!!v.customerId||!!v.leadId||!!v.opportunityId,{message:"Link an activity to a customer, lead or opportunity."});
export const taskSchema = z.object({
  customerId: uuid.nullable().optional(), leadId: uuid.nullable().optional(), opportunityId: uuid.nullable().optional(),
  title: z.string().trim().min(2).max(180), description: optionalText(5000),
  priority: z.enum(["low","normal","high","urgent"]).default("normal"),
  dueAt: z.string().datetime().nullable().optional(), assignedTo: uuid.nullable().optional(),
}).refine(v=>!!v.customerId||!!v.leadId||!!v.opportunityId,{message:"Link a task to a customer, lead or opportunity."});
export const taskUpdateSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(), description: optionalText(5000),
  priority: z.enum(["low","normal","high","urgent"]).optional(),
  status: z.enum(["open","in_progress","completed","cancelled"]).optional(),
  dueAt: z.string().datetime().nullable().optional(), assignedTo: uuid.nullable().optional(),
});
export const quoteSchema = z.object({
  customerId: uuid, opportunityId: uuid.nullable().optional(), issueDate: date, expiryDate: date,
  currency: z.string().trim().length(3).transform(v=>v.toUpperCase()),
  discountTotal: money.default(0), notes: optionalText(5000),
  lines: z.array(z.object({description:z.string().trim().min(2).max(300),quantity:z.number().finite().positive().max(999999),unitPrice:money,discountAmount:money.default(0),taxAmount:money.default(0)}).refine(v=>v.discountAmount<=v.quantity*v.unitPrice,{message:"Line discount cannot exceed line value."})).min(1).max(100),
}).refine(v=>v.expiryDate>=v.issueDate,{message:"Expiry date cannot be before issue date."});
export const quoteStatusSchema = z.object({ status: z.enum(["sent","accepted","rejected","cancelled"]) });
export const listSchema = z.object({
  q:z.string().trim().max(120).optional(), status:z.string().trim().max(30).optional(),
  assignedTo:uuid.optional(), from:date.optional(), to:date.optional(),
  page:z.coerce.number().int().min(1).default(1), limit:z.coerce.number().int().min(1).max(100).default(25),
}).refine(v=>!v.from||!v.to||v.from<=v.to,{message:"From date must not be after to date."});

export const activityListSchema = listSchema.extend({ customerId: uuid.optional(), leadId: uuid.optional(), opportunityId: uuid.optional() });
export const contactUpdateSchema = contactSchema.partial();
