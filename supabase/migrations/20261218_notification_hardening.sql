-- ==============================================================================
-- Kauseyah: Phase 8.1 Notification Atomic Claim & Durable Retry Migration
-- File: supabase/migrations/20261218_notification_hardening.sql
-- Status: PENDING CLIENT AUTHORIZATION (DO NOT EXECUTE WITHOUT APPROVAL)
--
-- Depends on: supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. EXTEND public.order_notification_logs FOR ATOMIC CLAIMS & RETRY BACKOFF
-- ------------------------------------------------------------------------------
ALTER TABLE public.order_notification_logs
  ADD COLUMN IF NOT EXISTS max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts >= 1 AND max_attempts <= 10),
  ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_permanent_failure BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ DEFAULT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'order_notification_logs_status_check'
  ) THEN
    ALTER TABLE public.order_notification_logs
      DROP CONSTRAINT order_notification_logs_status_check;
  END IF;

  ALTER TABLE public.order_notification_logs
    ADD CONSTRAINT order_notification_logs_status_check
    CHECK (status IN ('pending', 'sent', 'failed', 'skipped_unconfigured', 'exhausted'));
END $$;

CREATE INDEX IF NOT EXISTS idx_order_notification_logs_retry_queue
  ON public.order_notification_logs(status, is_permanent_failure, next_retry_at, locked_until);

-- ------------------------------------------------------------------------------
-- 2. ATOMIC CLAIM RPC: Prevents concurrent duplicate notification dispatch
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_order_notification(
  p_idempotency_key TEXT,
  p_channel TEXT,
  p_recipient_type TEXT,
  p_recipient TEXT,
  p_event_type TEXT,
  p_order_id UUID DEFAULT NULL,
  p_custom_request_id UUID DEFAULT NULL,
  p_payload JSONB DEFAULT '{}'::jsonb,
  p_lock_seconds INTEGER DEFAULT 60,
  p_max_attempts INTEGER DEFAULT 5
)
RETURNS TABLE(claimed BOOLEAN, reason TEXT, notification_id UUID, current_attempts INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.order_notification_logs%ROWTYPE;
  v_lock_interval INTERVAL;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized: service_role required';
  END IF;

  IF p_idempotency_key IS NULL OR btrim(p_idempotency_key) = '' THEN
    RETURN QUERY SELECT FALSE, 'invalid_key'::TEXT, NULL::UUID, 0;
    RETURN;
  END IF;

  v_lock_interval := make_interval(secs => GREATEST(10, LEAST(COALESCE(p_lock_seconds, 60), 600)));

  -- Attempt atomic initial insert
  INSERT INTO public.order_notification_logs (
    idempotency_key,
    channel,
    recipient_type,
    recipient,
    event_type,
    order_id,
    custom_request_id,
    status,
    attempts,
    max_attempts,
    payload,
    locked_until,
    last_attempt_at
  )
  VALUES (
    p_idempotency_key,
    p_channel,
    p_recipient_type,
    p_recipient,
    p_event_type,
    p_order_id,
    p_custom_request_id,
    'pending',
    0,
    GREATEST(1, LEAST(COALESCE(p_max_attempts, 5), 10)),
    COALESCE(p_payload, '{}'::jsonb),
    NOW() + v_lock_interval,
    NOW()
  )
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING * INTO v_row;

  IF FOUND THEN
    RETURN QUERY SELECT TRUE, 'claimed_new'::TEXT, v_row.id, v_row.attempts;
    RETURN;
  END IF;

  -- Lock existing row to inspect state safely
  SELECT * INTO v_row
  FROM public.order_notification_logs
  WHERE idempotency_key = p_idempotency_key
  FOR UPDATE;

  IF v_row.status = 'sent' THEN
    RETURN QUERY SELECT FALSE, 'already_sent'::TEXT, v_row.id, v_row.attempts;
    RETURN;
  END IF;

  IF v_row.is_permanent_failure OR v_row.status = 'exhausted' THEN
    RETURN QUERY SELECT FALSE, 'permanent_failure'::TEXT, v_row.id, v_row.attempts;
    RETURN;
  END IF;

  -- Active in-flight worker holds a valid lock
  IF v_row.status = 'pending' AND v_row.locked_until IS NOT NULL AND v_row.locked_until > NOW() THEN
    RETURN QUERY SELECT FALSE, 'in_progress'::TEXT, v_row.id, v_row.attempts;
    RETURN;
  END IF;

  -- Stale pending OR eligible failed retry
  IF (v_row.status = 'pending' AND (v_row.locked_until IS NULL OR v_row.locked_until <= NOW()))
     OR (v_row.status = 'failed' AND v_row.attempts < v_row.max_attempts AND (v_row.next_retry_at IS NULL OR v_row.next_retry_at <= NOW())) THEN
    UPDATE public.order_notification_logs
    SET status = 'pending',
        locked_until = NOW() + v_lock_interval,
        last_attempt_at = NOW()
    WHERE id = v_row.id;

    RETURN QUERY SELECT TRUE, 'claimed_retry'::TEXT, v_row.id, v_row.attempts;
    RETURN;
  END IF;

  RETURN QUERY SELECT FALSE, 'not_eligible'::TEXT, v_row.id, v_row.attempts;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_order_notification(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID, JSONB, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_order_notification(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID, JSONB, INTEGER, INTEGER) TO service_role;

-- ------------------------------------------------------------------------------
-- 3. DURABLE RETRY BATCH CLAIM RPC (FOR UPDATE SKIP LOCKED)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_failed_order_notifications(
  p_batch_size INTEGER DEFAULT 20,
  p_lock_seconds INTEGER DEFAULT 60
)
RETURNS SETOF public.order_notification_logs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_batch_size, 20), 100));
  v_lock_interval INTERVAL := make_interval(secs => GREATEST(10, LEAST(COALESCE(p_lock_seconds, 60), 600)));
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized: service_role required';
  END IF;

  RETURN QUERY
  WITH eligible AS (
    SELECT id
    FROM public.order_notification_logs
    WHERE is_permanent_failure = FALSE
      AND (
        (status = 'failed' AND attempts < max_attempts AND (next_retry_at IS NULL OR next_retry_at <= NOW()))
        OR (status = 'pending' AND locked_until IS NOT NULL AND locked_until <= NOW() AND attempts < max_attempts)
      )
    ORDER BY COALESCE(next_retry_at, created_at) ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.order_notification_logs n
  SET status = 'pending',
      locked_until = NOW() + v_lock_interval,
      last_attempt_at = NOW()
  FROM eligible
  WHERE n.id = eligible.id
  RETURNING n.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_failed_order_notifications(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_failed_order_notifications(INTEGER, INTEGER) TO service_role;

-- ==============================================================================
-- ROLLBACK INSTRUCTIONS (RUN ONLY WITH EXPLICIT APPROVAL)
-- ==============================================================================
-- DROP FUNCTION IF EXISTS public.claim_failed_order_notifications(INTEGER, INTEGER);
-- DROP FUNCTION IF EXISTS public.claim_order_notification(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID, JSONB, INTEGER, INTEGER);
-- DROP INDEX IF EXISTS idx_order_notification_logs_retry_queue;
-- ALTER TABLE public.order_notification_logs
--   DROP COLUMN IF EXISTS completed_at,
--   DROP COLUMN IF EXISTS is_permanent_failure,
--   DROP COLUMN IF EXISTS locked_until,
--   DROP COLUMN IF EXISTS next_retry_at,
--   DROP COLUMN IF EXISTS max_attempts;
-- ==============================================================================
