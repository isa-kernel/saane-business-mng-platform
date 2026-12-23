DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.inventory_stock_balances
    GROUP BY organization_id, branch_id, product_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot create inventory_stock_balances_org_branch_product_unique: duplicate organization/branch/product stock balance rows exist. Inspect and reconcile duplicates before retrying.';
  END IF;
END
$$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "inventory_stock_balances_org_branch_product_unique"
ON "public"."inventory_stock_balances" USING btree
("organization_id", "branch_id", "product_id");
