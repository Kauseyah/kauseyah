-- ==============================================================================
-- Kauseyah: Buy Now, Pre-Order, Custom Order & International Shipping Migration
-- File: supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql
-- Status: PENDING CLIENT AUTHORIZATION (DO NOT EXECUTE WITHOUT APPROVAL)
--
-- STRICT PRESERVATION GUARANTEES:
-- 1. 100% additive & idempotent (IF NOT EXISTS / DO $$ guards).
-- 2. Preserves all existing products, orders, order_items, and payment records.
-- 3. Existing products default to order_type = 'buy_now' and
--    is_international_shipping_available = FALSE.
-- 4. Zero DROP, TRUNCATE, or destructive ALTER operations.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. EXTEND public.products
-- ------------------------------------------------------------------------------
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS order_type TEXT NOT NULL DEFAULT 'buy_now',
  ADD COLUMN IF NOT EXISTS is_international_shipping_available BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pre_order_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pre_order_manufacturing_days INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS pre_order_dispatch_days INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS pre_order_description TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS custom_order_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS customization_instructions TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS customization_options JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS allow_reference_image BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS custom_min_quantity INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS custom_estimated_production_days INTEGER DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_order_type'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT chk_products_order_type
      CHECK (order_type IN ('buy_now', 'pre_order', 'custom_order'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_pre_order_mfg_days'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT chk_products_pre_order_mfg_days
      CHECK (pre_order_manufacturing_days IS NULL OR pre_order_manufacturing_days >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_pre_order_dispatch_days'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT chk_products_pre_order_dispatch_days
      CHECK (pre_order_dispatch_days IS NULL OR pre_order_dispatch_days >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_custom_min_qty'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT chk_products_custom_min_qty
      CHECK (custom_min_quantity >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_custom_prod_days'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT chk_products_custom_prod_days
      CHECK (custom_estimated_production_days IS NULL OR custom_estimated_production_days >= 1);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_products_order_type
  ON public.products(order_type);
CREATE INDEX IF NOT EXISTS idx_products_international_shipping
  ON public.products(is_international_shipping_available);

-- ------------------------------------------------------------------------------
-- 2. EXTEND public.orders
-- ------------------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS order_type TEXT NOT NULL DEFAULT 'buy_now',
  ADD COLUMN IF NOT EXISTS shipping_scope TEXT NOT NULL DEFAULT 'domestic',
  ADD COLUMN IF NOT EXISTS destination_country TEXT NOT NULL DEFAULT 'IN',
  ADD COLUMN IF NOT EXISTS payment_policy TEXT NOT NULL DEFAULT 'full_upfront',
  ADD COLUMN IF NOT EXISTS production_status TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS estimated_dispatch_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS custom_request_id UUID DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS admin_notes TEXT DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_orders_order_type'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT chk_orders_order_type
      CHECK (order_type IN ('buy_now', 'pre_order', 'custom_order', 'mixed'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_orders_shipping_scope'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT chk_orders_shipping_scope
      CHECK (shipping_scope IN ('domestic', 'international'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_orders_payment_policy'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT chk_orders_payment_policy
      CHECK (payment_policy IN ('full_upfront', 'advance_balance', 'after_confirmation', 'quotation_based'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_order_type
  ON public.orders(order_type);
CREATE INDEX IF NOT EXISTS idx_orders_shipping_scope
  ON public.orders(shipping_scope);
CREATE INDEX IF NOT EXISTS idx_orders_order_status
  ON public.orders(order_status);

-- ------------------------------------------------------------------------------
-- 3. EXTEND public.order_items (Item-level snapshots for mixed carts)
-- ------------------------------------------------------------------------------
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS order_type TEXT NOT NULL DEFAULT 'buy_now',
  ADD COLUMN IF NOT EXISTS is_international_shipping_available BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS manufacturing_days_snapshot INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS dispatch_days_snapshot INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS customization_snapshot JSONB DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_order_items_order_type'
  ) THEN
    ALTER TABLE public.order_items
      ADD CONSTRAINT chk_order_items_order_type
      CHECK (order_type IN ('buy_now', 'pre_order', 'custom_order'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_order_items_order_type
  ON public.order_items(order_type);

-- ------------------------------------------------------------------------------
-- 4. NEW TABLE: public.custom_order_requests
--    Kept strictly separate from confirmed paid orders until approved & paid.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.custom_order_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT NOT NULL UNIQUE,
  customer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name_snapshot TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  customization_description TEXT NOT NULL,
  preferred_size TEXT DEFAULT NULL,
  preferred_color TEXT DEFAULT NULL,
  preferred_design TEXT DEFAULT NULL,
  preferred_material TEXT DEFAULT NULL,
  other_specifications TEXT DEFAULT NULL,
  reference_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  destination_country TEXT NOT NULL DEFAULT 'IN',
  is_international BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'request_received' CHECK (
    status IN (
      'request_received',
      'under_review',
      'quotation_sent',
      'customer_approved',
      'payment_pending',
      'confirmed',
      'in_production',
      'quality_check',
      'shipped',
      'delivered',
      'rejected',
      'cancelled',
      'on_hold'
    )
  ),
  quotation_amount NUMERIC DEFAULT NULL CHECK (quotation_amount IS NULL OR quotation_amount >= 0),
  quotation_currency TEXT NOT NULL DEFAULT 'INR',
  quotation_valid_until TIMESTAMPTZ DEFAULT NULL,
  estimated_production_days INTEGER DEFAULT NULL CHECK (estimated_production_days IS NULL OR estimated_production_days >= 1),
  quotation_notes TEXT DEFAULT NULL,
  admin_notes TEXT DEFAULT NULL,
  approval_token_hash TEXT DEFAULT NULL,
  approval_token_expires_at TIMESTAMPTZ DEFAULT NULL,
  customer_approved_at TIMESTAMPTZ DEFAULT NULL,
  linked_order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Link orders.custom_request_id -> custom_order_requests.id safely
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_orders_custom_request'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT fk_orders_custom_request
      FOREIGN KEY (custom_request_id)
      REFERENCES public.custom_order_requests(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_custom_requests_status
  ON public.custom_order_requests(status);
CREATE INDEX IF NOT EXISTS idx_custom_requests_product
  ON public.custom_order_requests(product_id);
CREATE INDEX IF NOT EXISTS idx_custom_requests_email
  ON public.custom_order_requests(customer_email);
CREATE INDEX IF NOT EXISTS idx_custom_requests_created_at
  ON public.custom_order_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_custom_requests_token_hash
  ON public.custom_order_requests(approval_token_hash);

ALTER TABLE public.custom_order_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins have full access to custom_order_requests" ON public.custom_order_requests;
CREATE POLICY "Admins have full access to custom_order_requests"
  ON public.custom_order_requests
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Customers can view own custom_order_requests" ON public.custom_order_requests;
CREATE POLICY "Customers can view own custom_order_requests"
  ON public.custom_order_requests
  FOR SELECT
  TO authenticated
  USING (customer_id IS NOT NULL AND customer_id = auth.uid());

-- Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION public.update_custom_order_requests_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_custom_order_requests_updated_at ON public.custom_order_requests;
CREATE TRIGGER tr_custom_order_requests_updated_at
  BEFORE UPDATE ON public.custom_order_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.update_custom_order_requests_timestamp();

-- ------------------------------------------------------------------------------
-- 5. NEW TABLE: public.order_status_history
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
  custom_request_id UUID REFERENCES public.custom_order_requests(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by_role TEXT NOT NULL DEFAULT 'admin',
  notes TEXT DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_status_history_target CHECK (
    order_id IS NOT NULL OR custom_request_id IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order
  ON public.order_status_history(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_status_history_custom_req
  ON public.order_status_history(custom_request_id, created_at DESC);

ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins have full access to order_status_history" ON public.order_status_history;
CREATE POLICY "Admins have full access to order_status_history"
  ON public.order_status_history
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'admin'
    )
  );

-- ------------------------------------------------------------------------------
-- 6. NEW TABLE: public.order_notification_logs (Email & WhatsApp Reliability)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('admin', 'customer')),
  recipient TEXT NOT NULL,
  event_type TEXT NOT NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
  custom_request_id UUID REFERENCES public.custom_order_requests(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'sent', 'failed', 'skipped_unconfigured')
  ),
  attempts INTEGER NOT NULL DEFAULT 0,
  provider_message_id TEXT DEFAULT NULL,
  error_message TEXT DEFAULT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_attempt_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_notification_logs_order
  ON public.order_notification_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_order_notification_logs_custom_req
  ON public.order_notification_logs(custom_request_id);
CREATE INDEX IF NOT EXISTS idx_order_notification_logs_status
  ON public.order_notification_logs(status);

ALTER TABLE public.order_notification_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins have full access to order_notification_logs" ON public.order_notification_logs;
CREATE POLICY "Admins have full access to order_notification_logs"
  ON public.order_notification_logs
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'admin'
    )
  );

-- ------------------------------------------------------------------------------
-- 7. PRIVATE STORAGE BUCKET FOR CUSTOM ORDER REFERENCE IMAGES
--    Private bucket (public = false): access via signed URLs / admin only.
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'custom-order-references',
  'custom-order-references',
  false,
  10485760, -- 10MB per image
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Admins can manage custom order reference images" ON storage.objects;
CREATE POLICY "Admins can manage custom order reference images"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'custom-order-references'
    AND EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'admin'
    )
  )
  WITH CHECK (
    bucket_id = 'custom-order-references'
    AND EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'admin'
    )
  );

-- ==============================================================================
-- NON-DESTRUCTIVE ROLLBACK REFERENCE (RUN ONLY WITH EXPLICIT APPROVAL)
-- ==============================================================================
-- 1. Drop new tables only if empty / backed up:
--    DROP TABLE IF EXISTS public.order_notification_logs;
--    DROP TABLE IF EXISTS public.order_status_history;
--    ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS fk_orders_custom_request;
--    DROP TABLE IF EXISTS public.custom_order_requests;
--    DROP FUNCTION IF EXISTS public.update_custom_order_requests_timestamp();
-- 2. Remove added columns (causes loss of new fields only; preserves legacy data):
--    ALTER TABLE public.order_items
--      DROP COLUMN IF EXISTS customization_snapshot,
--      DROP COLUMN IF EXISTS dispatch_days_snapshot,
--      DROP COLUMN IF EXISTS manufacturing_days_snapshot,
--      DROP COLUMN IF EXISTS is_international_shipping_available,
--      DROP COLUMN IF EXISTS order_type;
--    ALTER TABLE public.orders
--      DROP COLUMN IF EXISTS admin_notes,
--      DROP COLUMN IF EXISTS custom_request_id,
--      DROP COLUMN IF EXISTS estimated_dispatch_at,
--      DROP COLUMN IF EXISTS production_status,
--      DROP COLUMN IF EXISTS payment_policy,
--      DROP COLUMN IF EXISTS destination_country,
--      DROP COLUMN IF EXISTS shipping_scope,
--      DROP COLUMN IF EXISTS order_type;
--    ALTER TABLE public.products
--      DROP COLUMN IF EXISTS custom_estimated_production_days,
--      DROP COLUMN IF EXISTS custom_min_quantity,
--      DROP COLUMN IF EXISTS allow_reference_image,
--      DROP COLUMN IF EXISTS customization_options,
--      DROP COLUMN IF EXISTS customization_instructions,
--      DROP COLUMN IF EXISTS custom_order_enabled,
--      DROP COLUMN IF EXISTS pre_order_description,
--      DROP COLUMN IF EXISTS pre_order_dispatch_days,
--      DROP COLUMN IF EXISTS pre_order_manufacturing_days,
--      DROP COLUMN IF EXISTS pre_order_enabled,
--      DROP COLUMN IF EXISTS is_international_shipping_available,
--      DROP COLUMN IF EXISTS order_type;
-- ==============================================================================
