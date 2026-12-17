# Phase 2 Schema Verification Audit

**Target Supabase Project Reference:** `ljdfvgvkzzjpugfxdhzk`  
**Verified Migration:** `supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql`

---

## 1. Verified `public.products` Columns (12 / 12)

| Column | Type | Default | Nullable |
|---|---|---|---|
| `allow_reference_image` | `boolean` | `true` | `NO` |
| `custom_estimated_production_days` | `integer` | `null` | `YES` |
| `custom_min_quantity` | `integer` | `1` | `NO` |
| `custom_order_enabled` | `boolean` | `false` | `NO` |
| `customization_instructions` | `text` | `null` | `YES` |
| `customization_options` | `jsonb` | `'[]'::jsonb` | `NO` |
| `is_international_shipping_available` | `boolean` | `false` | `NO` |
| `order_type` | `text` | `'buy_now'::text` | `NO` |
| `pre_order_description` | `text` | `null` | `YES` |
| `pre_order_dispatch_days` | `integer` | `null` | `YES` |
| `pre_order_enabled` | `boolean` | `false` | `NO` |
| `pre_order_manufacturing_days` | `integer` | `null` | `YES` |

---

## 2. Verified `public.orders` Columns (8 / 8) & `public.order_items` Columns (5 / 5)

- **`orders`:** `admin_notes`, `custom_request_id`, `destination_country`, `estimated_dispatch_at`, `order_type`, `payment_policy`, `production_status`, `shipping_scope`
- **`order_items`:** `customization_snapshot`, `dispatch_days_snapshot`, `is_international_shipping_available`, `manufacturing_days_snapshot`, `order_type`

---

## 3. Verified Tables, RLS & Storage Bucket

| Object | Type | Status |
|---|---|---|
| `public.custom_order_requests` | Table | Exists, `rowsecurity = true` |
| `public.order_status_history` | Table | Exists, `rowsecurity = true` |
| `public.order_notification_logs` | Table | Exists, `rowsecurity = true` |
| `custom-order-references` | Storage Bucket | Exists, `public = false`, `file_size_limit = 10485760` (10 MB) |

---

## 4. Remote Migration History (`supabase migration list --remote=ljdfvgvkzzjpugfxdhzk`)

- `20261114` — Applied
- `20261116` — Applied
- `20261117` — Applied
- `20261118` — Applied
- `20261217` — Applied
- `20261218` — Local only (not applied, as instructed)
