# Phase 8 — Production Deployment Plan

**Do not execute any step below without explicit client authorization.**

---

## Step 1: Pre-Deployment Backup
1. Take a fresh `pg_dump` / Supabase backup of the production database (`ljdfvgvkzzjpugfxdhzk`) before applying any schema changes.

## Step 2: Apply Approved Database Migration
1. Review `supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql`.
2. Run `npx supabase db push --dry-run` first to verify only `20261217_order_types_custom_orders_and_shipping.sql` is pending.
3. Apply the migration to production and verify:
   - `products.order_type` (`buy_now` default), `products.is_international_shipping_available` (`false` default).
   - `custom_order_requests`, `order_status_history`, `order_notification_logs` tables and RLS policies.
   - Private `custom-order-references` storage bucket (`public = false`).

## Step 3: Configure Environment Variables (Vercel)
1. Set `NEXT_PUBLIC_SITE_URL` to the production domain.
2. When approved, set `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ADMIN_NUMBER`, and `WHATSAPP_API_VERSION=v21.0`.

## Step 4: Activate Approved Business Policies
1. Update `ORDER_SYSTEM_POLICY_FLAGS` in `src/lib/order-management-schemas.ts` only after client sign-off on:
   - `preOrderPaymentPolicy`
   - `customOrderPaymentPolicy`
   - `internationalCheckoutEnabled` (+ international shipping rate rules)

## Step 5: Deploy & Smoke Test
1. Commit and push approved changes to `main` / deploy to Vercel.
2. Verify `/admin/products/new`, `/admin/orders`, `/admin/custom-orders`, `/admin/settings`, and `/products/[slug]` in production.
