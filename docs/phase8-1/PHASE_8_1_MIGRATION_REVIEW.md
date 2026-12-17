# Phase 8.1 — Migration Review (`20261218_notification_hardening.sql`)

**Migration File:** `supabase/migrations/20261218_notification_hardening.sql`  
**Execution Status:** **NOT APPLIED REMOTELY** (Pending explicit client authorization)  
**Prerequisite:** `supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql`

---

## 1. Schema Extensions

Adds the following columns to `public.order_notification_logs` using `ADD COLUMN IF NOT EXISTS`:
- `max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts >= 1 AND max_attempts <= 10)`
- `next_retry_at TIMESTAMPTZ DEFAULT NULL`
- `locked_until TIMESTAMPTZ DEFAULT NULL`
- `is_permanent_failure BOOLEAN NOT NULL DEFAULT FALSE`
- `completed_at TIMESTAMPTZ DEFAULT NULL`

Updates `order_notification_logs_status_check` to permit `'exhausted'` alongside `'pending'`, `'sent'`, `'failed'`, and `'skipped_unconfigured'`.

Adds composite index:
- `idx_order_notification_logs_retry_queue` on `(status, is_permanent_failure, next_retry_at, locked_until)`

---

## 2. Security-Definer RPCs & Grants

| Function | Security | `search_path` | Authorization | Grants |
|---|---|---|---|---|
| `public.claim_order_notification(...)` | `SECURITY DEFINER` | `public, pg_temp` | `auth.role() IS DISTINCT FROM 'service_role'` raises exception | Revoked from `PUBLIC, anon, authenticated`; granted to `service_role` |
| `public.claim_failed_order_notifications(...)` | `SECURITY DEFINER` | `public, pg_temp` | `auth.role() IS DISTINCT FROM 'service_role'` raises exception | Revoked from `PUBLIC, anon, authenticated`; granted to `service_role` |

Both RPCs use `make_interval(secs => GREATEST(10, LEAST(COALESCE(p_lock_seconds, 60), 600)))` and clamp batch/attempt bounds safely.

---

## 3. Rollback Plan

Non-destructive rollback statements are included at the bottom of `supabase/migrations/20261218_notification_hardening.sql`:
1. Drop `public.claim_failed_order_notifications(INTEGER, INTEGER)`.
2. Drop `public.claim_order_notification(...)`.
3. Drop `idx_order_notification_logs_retry_queue`.
4. Drop the 5 added retry-tracking columns from `public.order_notification_logs` (preserving existing notification log history).
