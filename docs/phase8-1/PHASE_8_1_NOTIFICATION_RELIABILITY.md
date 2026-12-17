# Phase 8.1 — Notification Reliability & Architecture

## 1. Atomic Idempotency Claim Flow

Every notification channel (`email`, `whatsapp`) and recipient (`admin`, `customer`) uses a deterministic key built by `buildNotificationIdempotencyKey(eventType, channel, recipientType, entityId, suffix)`.

1. **Before dispatching**, `claimNotificationSlot()` invokes `public.claim_order_notification(...)`:
   - Executes `INSERT INTO public.order_notification_logs (...) ON CONFLICT (idempotency_key) DO NOTHING`.
   - If inserted, returns `claimed = true` with `status = 'pending'` and `locked_until = NOW() + lock_interval`.
   - If the key already exists, locks the row with `FOR UPDATE`:
     - Returns `claimed = false` if `status = 'sent'`, `is_permanent_failure = TRUE`, or `status = 'exhausted'`.
     - Returns `claimed = false` if `status = 'pending'` and `locked_until > NOW()` (active worker in flight).
     - Reclaims the slot (`claimed = true`, `status = 'pending'`, refreshed `locked_until`) only if `status = 'pending'` with an expired lock (stale worker crash recovery) or `status = 'failed'` with `attempts < max_attempts` and `next_retry_at <= NOW()`.
2. **Legacy Phase 2 Fallback:** If `claim_order_notification` is not yet deployed, `claimNotificationSlot()` falls back to an atomic `INSERT` into `order_notification_logs`, treating Postgres unique violation `23505` as `claimed = false` (never falling back to check-then-insert).
3. **Fail-Closed Guarantee:** On any unexpected database error or exception, `claimNotificationSlot()` returns `claimed = false` and aborts dispatch so duplicate messages are never silently sent.

---

## 2. Durable Retry & Exponential Backoff

When a claimed dispatch fails, `finalizeNotificationSlot()` updates the row:
- Increments `attempts` and clears `locked_until = NULL`.
- Classifies permanent errors via `isPermanentNotificationFailure()` (invalid WhatsApp/email recipient, missing credentials/recipient, invalid template, HTTP 400/401/403/404, unsubscribed).
- Marks `status = 'exhausted'` when `nextAttempts >= maxAttempts` (default `5`).
- Schedules `next_retry_at` using `computeNextRetryAt(attempts, 60)` for retryable failures:
  - Attempt 1 → `+60s`
  - Attempt 2 → `+120s`
  - Attempt 3 → `+240s`
  - Attempt 4 → `+480s`
  - Capped at `3600s` (1 hour)
- `processPendingNotificationRetries(batchSize = 20)` calls `claim_failed_order_notifications` (`FOR UPDATE SKIP LOCKED`) so concurrent retry workers never double-process the same notification.
- `/api/internal/notifications/retry` (`POST`) is protected by `Bearer ${CRON_SECRET}` or an authenticated `user_roles.role === 'admin'` session and is **not** scheduled in production.

---

## 3. Quotation Approval & Rejection Wiring

`respondToQuotation` in `src/app/actions/custom-order-actions.ts`:
1. Validates the raw token via `getQuotationByApprovalToken` (SHA-256 hash lookup, `status = 'quotation_sent'`, expiry check).
2. Atomically clears `approval_token_hash = null` and updates `status` (`customer_approved` or `rejected`), returning `customer_email` in the server-side update projection without exposing it to the public lookup response.
3. Logs `order_status_history`.
4. Calls `notifyQuotationDecision(...)` inside a non-blocking `try/catch`:
   - Dispatches `custom_order_quotation_approved` or `custom_order_quotation_rejected`.
   - Sends confirmation email to the customer and alert email + WhatsApp alert to the admin.
   - Never includes `admin_notes` or private `custom-order-references` URLs in any email or WhatsApp payload.
