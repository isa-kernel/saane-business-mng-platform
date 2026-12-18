import { boolean, pgTable, timestamp, uniqueIndex, uuid, varchar, text, foreignKey } from "drizzle-orm/pg-core";
import { branches, organizations } from "./organizations";
import { users } from "./users";

export const posReceiptSettings = pgTable("pos_receipt_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  branchId: uuid("branch_id").notNull(),
  displayName: varchar("display_name", { length: 180 }),
  address: varchar("address", { length: 500 }),
  phone: varchar("phone", { length: 40 }),
  email: varchar("email", { length: 255 }),
  website: varchar("website", { length: 255 }),
  logoUrl: varchar("logo_url", { length: 1000 }),
  footer: text("footer"),
  showTaxBreakdown: boolean("show_tax_breakdown").default(true).notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ columns: [t.organizationId, t.branchId], foreignColumns: [branches.organizationId, branches.id], name: "pos_receipt_settings_branch_fk" }).onDelete("restrict"),
  uniqueIndex("pos_receipt_settings_org_branch_unique").on(t.organizationId, t.branchId),
]);
