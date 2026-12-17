# Phase 8 — Security Audit

**Classification:** No unresolved Critical or High security vulnerabilities in the implemented local code.

---

## 1. Security Controls Verified

| Control Area | Implementation | Status |
| :--- | :--- | :--- |
| **Admin Authorization** | `getAdminClient()` / `verifyAdminUser()` checks `supabase.auth.getUser()` + `user_roles.role === 'admin'` before using `SUPABASE_SERVICE_ROLE_KEY`. | PASS |
| **Server-Side Totals & Order Types** | `calculateSecureOrderTotals` ignores client-supplied prices, discounts, shipping, and `orderType`, querying `products` directly. | PASS |
| **Razorpay Verification** | `/api/razorpay/verify` uses HMAC-SHA256 with constant-time `crypto.timingSafeEqual`. | PASS |
| **Private Reference Images** | Bucket `custom-order-references` is `public = false`; uploads use server-validated signed upload tokens (JPEG/PNG/WebP, <= 10MB); admin views use 600s signed URLs; WhatsApp omits URLs. | PASS |
| **Quotation Approval Tokens** | 32-byte random token; DB stores only `sha256(token)` + `approval_token_expires_at`; `respondToQuotation` clears `approval_token_hash` atomically for single-use; `getQuotationByApprovalToken` strips `admin_notes`. | PASS |
| **HTML Escaping** | Email templates in `src/lib/notifications.ts` escape user-supplied fields via `escapeHtml`. | PASS |
| **Credential Protection** | `RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `WHATSAPP_ACCESS_TOKEN` are server-only; `NotificationSettingsPanel` displays only boolean status and masked phone number. | PASS |

---

## 2. Findings by Severity

- **Critical:** None.
- **High:** None.
- **Medium:**
  1. **Notification Idempotency Concurrency Window:** `isAlreadyDispatched()` checks `order_notification_logs` before sending, then upserts after sending. Two simultaneous invocations for the exact same `idempotency_key` before the first completes could both pass the pre-check. *Mitigation:* Insert a `pending` lock row with `ON CONFLICT DO NOTHING` before sending in a future hardening pass.
  2. **Quotation Approval/Rejection Notification Trigger:** `NotificationEventType` defines `custom_order_quotation_approved` and `custom_order_quotation_rejected`, but `respondToQuotation` currently updates DB/history without dispatching an admin notification email/WhatsApp yet.
  3. **Durable Retry Queue:** Failed WhatsApp/Email deliveries are logged in `order_notification_logs` (`status = 'failed'`, `attempts`), and `sendWhatsAppCloudMessage` performs immediate transient retries (up to 2), but there is no scheduled cron worker retrying `status = 'failed'` rows asynchronously.
- **Low:**
  1. **In-App `middleware` Deprecation Warning:** Next.js 16 reports `The "middleware" file convention is deprecated. Please use "proxy" instead.` (pre-existing).
  2. **Live RLS / Postgres Testing Pending:** RLS policies in `20261217_order_types_custom_orders_and_shipping.sql` are verified by static SQL review, not yet against a live migrated Postgres instance.
