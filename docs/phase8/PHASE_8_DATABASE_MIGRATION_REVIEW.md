# Phase 8 — Database & Migration Review

**Target File:** `supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql`  
**Execution Status:** Local only — **NOT executed against production or remote Supabase**.

---

## 1. Schema & Ordering Verification

- **Migration Sequence:** `20261114` -> `20261116` -> `20261117` -> `20261118` -> `20261217` (unique timestamp, no collisions).
- **Backward Compatibility:**
  - `products.order_type` defaults to `'buy_now'`.
  - `products.is_international_shipping_available` defaults to `FALSE`.
  - `orders.order_type` defaults to `'buy_now'`, `orders.shipping_scope` defaults to `'domestic'`, `orders.destination_country` defaults to `'IN'`, `orders.payment_policy` defaults to `'full_upfront'`.
  - `order_items` snapshots `order_type`, `is_international_shipping_available`, `manufacturing_days_snapshot`, `dispatch_days_snapshot`, `customization_snapshot`.
- **Idempotency:** Uses `ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `DO $$ ... IF NOT EXISTS (SELECT 1 FROM pg_constraint ...)` blocks, and `ON CONFLICT (id) DO NOTHING` for `storage.buckets`.
- **Constraints & FKs:**
  - `custom_order_requests.product_id` -> `products(id) ON DELETE RESTRICT` (prevents orphaned custom requests).
  - `orders.custom_request_id` -> `custom_order_requests(id) ON DELETE SET NULL`.
  - `order_notification_logs.idempotency_key TEXT NOT NULL UNIQUE`.
  - `order_status_history` enforces `CHECK (order_id IS NOT NULL OR custom_request_id IS NOT NULL)`.
- **Triggers & Security:** `update_custom_order_requests_timestamp()` uses `SECURITY DEFINER` with `SET search_path = public, pg_temp`.

---

## 2. Migration Risks

1. **Unapplied Schema Dependency:** Features requiring `custom_order_requests`, `order_status_history`, `order_notification_logs`, `custom-order-references` bucket, or `products.order_type` will return explicit migration-pending errors until `20261217` is applied.
2. **Legacy Compatibility Verified:** `order-utils.ts`, `checkout.ts`, `orders.ts`, and `/admin/orders` include graceful fallbacks when Phase 2 columns are absent so existing `buy_now` domestic orders continue functioning.
