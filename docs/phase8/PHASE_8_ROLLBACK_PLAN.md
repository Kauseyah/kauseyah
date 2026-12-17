# Phase 8 — Rollback & Recovery Plan

---

## 1. Application Rollback (Zero Data Loss)
- Revert or redeploy the previous Vercel deployment / Git commit (`94cf6dc` or prior release tag).
- Because `20261217_order_types_custom_orders_and_shipping.sql` is strictly additive and existing `products`, `orders`, and `order_items` columns remain untouched, the previous application version continues operating normally even if the migration was applied.

## 2. Feature Gate Rollback (Instant Disable)
- To immediately disable Pre-Order checkout, Custom Order conversion, or International checkout without reverting code, reset `ORDER_SYSTEM_POLICY_FLAGS` in `src/lib/order-management-schemas.ts` back to:
  - `preOrderPaymentPolicy: "unapproved"`
  - `customOrderPaymentPolicy: "unapproved"`
  - `internationalCheckoutEnabled: false`

## 3. Database Rollback (Only With Explicit Authorization & Backup)
- **Do NOT drop tables containing live customer custom requests or orders without exporting a backup first.**
- Non-destructive rollback SQL (for an unpopulated or backed-up migration) is documented in `supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql` lines 313–347.
- If production data was already written, restore from the Step 1 pre-migration `pg_dump` backup into a staging instance first to verify before any production restore.
