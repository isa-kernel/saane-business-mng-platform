import { z } from "zod";
const uuid=z.string().uuid();
const date=z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/);
const money=z.number().finite().min(0).max(999999999999);
const qty=z.number().finite().positive().max(999999999);
const nullableText=(max:number)=>z.string().trim().max(max).nullable().optional();
export const supplierSchema=z.object({
  code:z.string().trim().min(1).max(50),name:z.string().trim().min(2).max(180),
  contactName:nullableText(180),email:z.string().email().max(255).nullable().optional(),
  phone:nullableText(40),taxNumber:nullableText(80),address:nullableText(3000),
  paymentTermsDays:z.number().int().min(0).max(365).default(0),notes:nullableText(5000),
});
export const supplierUpdateSchema=supplierSchema.partial().extend({status:z.enum(["active","inactive"]).optional()});
const line=z.object({productId:uuid,description:z.string().trim().min(2).max(300),quantity:qty,unitCost:money,discountAmount:money.default(0),taxAmount:money.default(0)}).refine(v=>v.discountAmount<=v.quantity*v.unitCost,{message:"Discount cannot exceed line value."});
export const purchaseOrderSchema=z.object({
  supplierId:uuid,orderDate:date,expectedDate:date.nullable().optional(),
  currency:z.string().trim().length(3).transform(v=>v.toUpperCase()),
  notes:nullableText(5000),lines:z.array(line).min(1).max(200),
});
export const listSchema=z.object({q:z.string().trim().max(120).optional(),status:z.string().trim().max(30).optional(),from:date.optional(),to:date.optional(),page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)}).refine(v=>!v.from||!v.to||v.from<=v.to);
export const receiveSchema=z.object({
  receivedDate:date,deliveryNote:nullableText(120),notes:nullableText(3000),
  lines:z.array(z.object({purchaseOrderLineId:uuid,quantityReceived:qty})).min(1).max(200),
});
export const returnSchema=z.object({
  supplierId:uuid,purchaseOrderId:uuid.nullable().optional(),returnDate:date,
  reason:z.string().trim().min(3).max(500),
  lines:z.array(z.object({productId:uuid,quantity:qty,unitCost:money})).min(1).max(200),
});
export const decisionSchema=z.object({decision:z.enum(["approve","reject"]),reason:nullableText(500).optional()});

export const requisitionSchema=z.object({
  requestedDate:date,requiredDate:date.nullable().optional(),purpose:z.string().trim().min(3).max(500),
  lines:z.array(z.object({productId:uuid,description:z.string().trim().min(2).max(300),quantity:qty,estimatedUnitCost:money.default(0)})).min(1).max(200),
});
export const requisitionConvertSchema=z.object({
  supplierId:uuid,orderDate:date,expectedDate:date.nullable().optional(),
  currency:z.string().trim().length(3).transform(v=>v.toUpperCase()),notes:nullableText(5000),
});
