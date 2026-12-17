import { createClient as createAdminClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { escapeHtml } from "@/lib/newsletter-email";
import { sendOrderReceipt, sendAdminOrderNotification } from "@/lib/email";
import {
  getWhatsAppConfigStatus,
  sendWhatsAppCloudMessage,
} from "@/lib/whatsapp";

export type NotificationEventType =
  | "new_buy_now_order"
  | "new_pre_order"
  | "new_custom_order_request"
  | "custom_order_quotation_sent"
  | "custom_order_quotation_approved"
  | "custom_order_quotation_rejected"
  | "payment_confirmation"
  | "order_status_changed"
  | "pre_order_manufacturing_started"
  | "pre_order_ready_for_dispatch"
  | "order_shipped"
  | "order_delivered";

export const DEFAULT_MAX_NOTIFICATION_ATTEMPTS = 5;

export function buildNotificationIdempotencyKey(
  eventType: NotificationEventType,
  channel: "email" | "whatsapp",
  recipientType: "admin" | "customer",
  entityId: string,
  suffix?: string
): string {
  return [eventType, channel, recipientType, entityId, suffix || "v1"].join(":");
}

/**
 * Exponential backoff delay for retryable notification failures (capped at 1 hour).
 */
export function computeNextRetryAt(
  attempts: number,
  baseDelaySeconds = 60,
  nowMs = Date.now()
): string {
  const exponent = Math.max(0, attempts - 1);
  const delaySeconds = Math.min(3600, baseDelaySeconds * Math.pow(2, exponent));
  return new Date(nowMs + delaySeconds * 1000).toISOString();
}

/**
 * Classifies non-retryable errors so invalid recipients or misconfigured
 * templates are never retried indefinitely.
 */
export function isPermanentNotificationFailure(errorMessage?: string | null): boolean {
  if (!errorMessage) return false;
  const lower = errorMessage.toLowerCase();
  return (
    lower.includes("invalid whatsapp recipient") ||
    lower.includes("invalid email") ||
    lower.includes("not configured") ||
    lower.includes("missing recipient") ||
    lower.includes("template") ||
    lower.includes("http 400") ||
    lower.includes("http 401") ||
    lower.includes("http 403") ||
    lower.includes("http 404") ||
    lower.includes("unsubscribed")
  );
}

function getAdminClientSafe() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

function getAdminEmailRecipient(): string {
  return (
    process.env.ADMIN_ORDER_NOTIFICATION_EMAIL ||
    process.env.ADMIN_EMAIL ||
    "shwetarao17@gmail.com"
  );
}

function getFromEmail(): string {
  return process.env.RESEND_FROM_EMAIL || "Kauseyah Orders <orders@kauseyah.com>";
}

function isMissingNotificationSchemaError(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("order_notification_logs") ||
    lower.includes("claim_order_notification") ||
    lower.includes("schema cache")
  );
}

interface ClaimResult {
  claimed: boolean;
  reason: string;
  notificationId?: string | null;
  currentAttempts: number;
  schemaPending?: boolean;
}

/**
 * Atomically claims a notification slot BEFORE dispatching.
 * Uses claim_order_notification RPC (or atomic INSERT fallback on unique key).
 * Fails closed on unexpected DB errors so duplicates are never sent.
 */
async function claimNotificationSlot(params: {
  idempotencyKey: string;
  channel: "email" | "whatsapp";
  recipientType: "admin" | "customer";
  recipient: string;
  eventType: NotificationEventType;
  orderId?: string | null;
  customRequestId?: string | null;
  payload: Record<string, any>;
}): Promise<ClaimResult> {
  const admin = getAdminClientSafe();
  if (!admin) {
    return { claimed: true, reason: "no_db_client", currentAttempts: 0, schemaPending: true };
  }

  try {
    const { data: rpcData, error: rpcErr } = await admin.rpc("claim_order_notification", {
      p_idempotency_key: params.idempotencyKey,
      p_channel: params.channel,
      p_recipient_type: params.recipientType,
      p_recipient: params.recipient,
      p_event_type: params.eventType,
      p_order_id: params.orderId || null,
      p_custom_request_id: params.customRequestId || null,
      p_payload: params.payload,
      p_lock_seconds: 60,
      p_max_attempts: DEFAULT_MAX_NOTIFICATION_ATTEMPTS,
    });

    if (!rpcErr && Array.isArray(rpcData) && rpcData.length > 0) {
      const row = rpcData[0];
      return {
        claimed: Boolean(row.claimed),
        reason: String(row.reason || "rpc"),
        notificationId: row.notification_id || null,
        currentAttempts: Number(row.current_attempts || 0),
      };
    }

    if (rpcErr && !isMissingNotificationSchemaError(rpcErr.message)) {
      console.error("[Notifications] Atomic claim RPC error (failing closed):", rpcErr.message);
      return { claimed: false, reason: "db_claim_error", currentAttempts: 0 };
    }
  } catch (err: any) {
    console.error("[Notifications] Atomic claim RPC exception (failing closed):", err?.message);
    return { claimed: false, reason: "db_claim_exception", currentAttempts: 0 };
  }

  // Fallback when Phase 8.1 RPC is not yet applied, but Phase 2 table exists:
  // Atomic INSERT with unique idempotency_key (never check-then-insert!).
  try {
    const { data: inserted, error: insertErr } = await admin
      .from("order_notification_logs")
      .insert({
        idempotency_key: params.idempotencyKey,
        channel: params.channel,
        recipient_type: params.recipientType,
        recipient: params.recipient,
        event_type: params.eventType,
        order_id: params.orderId || null,
        custom_request_id: params.customRequestId || null,
        status: "pending",
        attempts: 0,
        payload: params.payload,
        last_attempt_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (!insertErr && inserted) {
      return {
        claimed: true,
        reason: "claimed_insert",
        notificationId: inserted.id,
        currentAttempts: 0,
      };
    }

    if (insertErr?.code === "23505") {
      return { claimed: false, reason: "already_claimed_conflict", currentAttempts: 1 };
    }

    if (insertErr && isMissingNotificationSchemaError(insertErr.message)) {
      return { claimed: true, reason: "schema_pending", currentAttempts: 0, schemaPending: true };
    }

    return { claimed: false, reason: "db_insert_error", currentAttempts: 0 };
  } catch {
    return { claimed: false, reason: "db_insert_exception", currentAttempts: 0 };
  }
}

async function finalizeNotificationSlot(params: {
  idempotencyKey: string;
  schemaPending?: boolean;
  status: "sent" | "failed" | "skipped_unconfigured";
  nextAttempts: number;
  maxAttempts?: number;
  providerMessageId?: string | null;
  errorMessage?: string | null;
}) {
  if (params.schemaPending) return;
  const admin = getAdminClientSafe();
  if (!admin) return;

  const maxAttempts = params.maxAttempts ?? DEFAULT_MAX_NOTIFICATION_ATTEMPTS;
  const permanent =
    params.status === "failed" &&
    (isPermanentNotificationFailure(params.errorMessage) || params.nextAttempts >= maxAttempts);

  const finalStatus =
    params.status === "failed" && params.nextAttempts >= maxAttempts ? "exhausted" : params.status;

  const extendedPayload: Record<string, any> = {
    status: finalStatus,
    attempts: params.nextAttempts,
    provider_message_id: params.providerMessageId || null,
    error_message: params.errorMessage || null,
    last_attempt_at: new Date().toISOString(),
    locked_until: null,
    is_permanent_failure: permanent,
    next_retry_at:
      finalStatus === "failed" && !permanent ? computeNextRetryAt(params.nextAttempts) : null,
    completed_at: finalStatus === "sent" ? new Date().toISOString() : null,
  };

  try {
    const { error } = await admin
      .from("order_notification_logs")
      .update(extendedPayload)
      .eq("idempotency_key", params.idempotencyKey);

    if (error && error.message.toLowerCase().includes("locked_until")) {
      // Phase 2 schema without Phase 8.1 retry columns
      await admin
        .from("order_notification_logs")
        .update({
          status: params.status,
          attempts: params.nextAttempts,
          provider_message_id: params.providerMessageId || null,
          error_message: params.errorMessage || null,
          last_attempt_at: new Date().toISOString(),
        })
        .eq("idempotency_key", params.idempotencyKey);
    }
  } catch {
    // Non-blocking
  }
}

async function dispatchResendEmail(params: {
  idempotencyKey: string;
  eventType: NotificationEventType;
  recipientType: "admin" | "customer";
  to: string;
  subject: string;
  html: string;
  orderId?: string | null;
  customRequestId?: string | null;
}) {
  const claim = await claimNotificationSlot({
    idempotencyKey: params.idempotencyKey,
    channel: "email",
    recipientType: params.recipientType,
    recipient: params.to,
    eventType: params.eventType,
    orderId: params.orderId,
    customRequestId: params.customRequestId,
    payload: { subject: params.subject, html: params.html },
  });

  if (!claim.claimed) {
    return { success: true, deduplicated: true, reason: claim.reason };
  }

  const nextAttempts = claim.currentAttempts + 1;
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    await finalizeNotificationSlot({
      idempotencyKey: params.idempotencyKey,
      schemaPending: claim.schemaPending,
      status: "skipped_unconfigured",
      nextAttempts: claim.currentAttempts,
      errorMessage: "RESEND_API_KEY is not configured.",
    });
    return { success: false, status: "skipped_unconfigured" as const };
  }

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from: getFromEmail(),
      to: [params.to],
      subject: params.subject,
      html: params.html,
    });

    if (error) {
      await finalizeNotificationSlot({
        idempotencyKey: params.idempotencyKey,
        schemaPending: claim.schemaPending,
        status: "failed",
        nextAttempts,
        errorMessage: error.message,
      });
      return { success: false, error: error.message };
    }

    await finalizeNotificationSlot({
      idempotencyKey: params.idempotencyKey,
      schemaPending: claim.schemaPending,
      status: "sent",
      nextAttempts,
      providerMessageId: data?.id || null,
    });
    return { success: true, id: data?.id };
  } catch (err: any) {
    await finalizeNotificationSlot({
      idempotencyKey: params.idempotencyKey,
      schemaPending: claim.schemaPending,
      status: "failed",
      nextAttempts,
      errorMessage: err?.message || "Email dispatch exception",
    });
    return { success: false, error: err?.message };
  }
}

async function dispatchWhatsApp(params: {
  idempotencyKey: string;
  eventType: NotificationEventType;
  recipientType: "admin" | "customer";
  to: string;
  text: string;
  orderId?: string | null;
  customRequestId?: string | null;
}) {
  const claim = await claimNotificationSlot({
    idempotencyKey: params.idempotencyKey,
    channel: "whatsapp",
    recipientType: params.recipientType,
    recipient: params.to,
    eventType: params.eventType,
    orderId: params.orderId,
    customRequestId: params.customRequestId,
    payload: { text: params.text },
  });

  if (!claim.claimed) {
    return { success: true, deduplicated: true, reason: claim.reason };
  }

  const res = await sendWhatsAppCloudMessage({
    to: params.to,
    text: params.text,
  });

  await finalizeNotificationSlot({
    idempotencyKey: params.idempotencyKey,
    schemaPending: claim.schemaPending,
    status: res.status,
    nextAttempts: claim.currentAttempts + Math.max(1, res.attempts),
    providerMessageId: res.messageId || null,
    errorMessage: res.error || null,
  });

  return res;
}

// ─── Event Dispatchers ────────────────────────────────────────────────────────

export async function notifyNewOrderReceived(params: {
  orderId: string;
  orderType: "buy_now" | "pre_order" | "mixed" | "custom_order";
  shippingScope: "domestic" | "international";
  orderData: any;
  verifiedCartItems: any[];
}) {
  const eventType: NotificationEventType =
    params.orderType === "pre_order" ? "new_pre_order" : "new_buy_now_order";

  // 1. Customer Email Receipt (atomic claim before send)
  if (params.orderData.email) {
    const custKey = buildNotificationIdempotencyKey(eventType, "email", "customer", params.orderId);
    const custClaim = await claimNotificationSlot({
      idempotencyKey: custKey,
      channel: "email",
      recipientType: "customer",
      recipient: params.orderData.email,
      eventType,
      orderId: params.orderId,
      payload: { orderId: params.orderId },
    });
    if (custClaim.claimed) {
      const custRes = await sendOrderReceipt(
        params.orderData.email,
        params.orderId,
        params.orderData,
        params.verifiedCartItems
      );
      await finalizeNotificationSlot({
        idempotencyKey: custKey,
        schemaPending: custClaim.schemaPending,
        status: custRes?.success ? "sent" : "failed",
        nextAttempts: custClaim.currentAttempts + 1,
        errorMessage: custRes?.reason || null,
      });
    }
  }

  // 2. Admin Email Alert (atomic claim before send)
  const adminEmail = getAdminEmailRecipient();
  const adminEmailKey = buildNotificationIdempotencyKey(eventType, "email", "admin", params.orderId);
  const adminClaim = await claimNotificationSlot({
    idempotencyKey: adminEmailKey,
    channel: "email",
    recipientType: "admin",
    recipient: adminEmail,
    eventType,
    orderId: params.orderId,
    payload: { orderId: params.orderId },
  });
  if (adminClaim.claimed) {
    const adminRes = await sendAdminOrderNotification(
      params.orderId,
      params.orderData,
      params.verifiedCartItems
    );
    await finalizeNotificationSlot({
      idempotencyKey: adminEmailKey,
      schemaPending: adminClaim.schemaPending,
      status: adminRes?.success ? "sent" : "failed",
      nextAttempts: adminClaim.currentAttempts + 1,
      errorMessage: adminRes?.reason || null,
    });
  }

  // 3. Admin WhatsApp Notification (gracefully skips if unconfigured)
  const adminWa = process.env.WHATSAPP_ADMIN_NUMBER?.trim() || "";
  const shortId = params.orderId.split("-")[0].toUpperCase();
  const firstProduct = params.verifiedCartItems[0]?.product?.name || "Order Items";
  const totalQty = params.verifiedCartItems.reduce((s, i) => s + (i.quantity || 1), 0);

  const waText = [
    params.orderType === "pre_order" ? "NEW PRE-ORDER RECEIVED" : "NEW ORDER RECEIVED",
    `Order ID: #${shortId}`,
    `Order Type: ${params.orderType.toUpperCase()}`,
    `Customer: ${params.orderData.shipping_name || "Customer"}`,
    `Phone: ${params.orderData.shipping_phone || "N/A"}`,
    `Product: ${firstProduct}`,
    `Quantity: ${totalQty}`,
    `Shipping: ${params.shippingScope === "international" ? "International" : "Domestic"}`,
    `Payment Status: ${params.orderData.payment_status || "pending"}`,
    "Please review this order in the Kauseyah Admin Panel.",
  ].join("\n");

  await dispatchWhatsApp({
    idempotencyKey: buildNotificationIdempotencyKey(eventType, "whatsapp", "admin", params.orderId),
    eventType,
    recipientType: "admin",
    to: adminWa,
    text: waText,
    orderId: params.orderId,
  });
}

export async function notifyNewCustomOrderRequest(params: {
  requestId: string;
  requestNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  productName: string;
  quantity: number;
  customizationDescription: string;
}) {
  await Promise.allSettled([
    dispatchResendEmail({
      idempotencyKey: buildNotificationIdempotencyKey(
        "new_custom_order_request",
        "email",
        "customer",
        params.requestId
      ),
      eventType: "new_custom_order_request",
      recipientType: "customer",
      to: params.customerEmail,
      subject: `Custom Order Request Received (${params.requestNumber}) — Kauseyah`,
      html: `<p>Dear ${escapeHtml(params.customerName)},</p>
        <p>We have received your custom order request <strong>${escapeHtml(params.requestNumber)}</strong> for <strong>${escapeHtml(params.productName)}</strong> (Qty: ${params.quantity}).</p>
        <p>Our artisan team will review your requirements and share a quotation shortly. No payment has been charged yet.</p>`,
      customRequestId: params.requestId,
    }),
    dispatchResendEmail({
      idempotencyKey: buildNotificationIdempotencyKey(
        "new_custom_order_request",
        "email",
        "admin",
        params.requestId
      ),
      eventType: "new_custom_order_request",
      recipientType: "admin",
      to: getAdminEmailRecipient(),
      subject: `New Custom Order Request: ${params.requestNumber} — ${params.productName}`,
      html: `<p><strong>Request ID:</strong> ${escapeHtml(params.requestNumber)}</p>
        <p><strong>Customer:</strong> ${escapeHtml(params.customerName)} (${escapeHtml(params.customerEmail)}, ${escapeHtml(params.customerPhone)})</p>
        <p><strong>Product:</strong> ${escapeHtml(params.productName)} (Qty: ${params.quantity})</p>
        <p><strong>Customization:</strong> ${escapeHtml(params.customizationDescription)}</p>
        <p><strong>Reference Images:</strong> View in Kauseyah Admin Panel</p>`,
      customRequestId: params.requestId,
    }),
    dispatchWhatsApp({
      idempotencyKey: buildNotificationIdempotencyKey(
        "new_custom_order_request",
        "whatsapp",
        "admin",
        params.requestId
      ),
      eventType: "new_custom_order_request",
      recipientType: "admin",
      to: process.env.WHATSAPP_ADMIN_NUMBER?.trim() || "",
      // Never expose private reference image URLs in WhatsApp messages
      text: [
        "NEW CUSTOM ORDER REQUEST",
        `Request ID: #${params.requestNumber}`,
        `Customer: ${params.customerName}`,
        `Product: ${params.productName}`,
        `Quantity: ${params.quantity}`,
        `Customization: ${params.customizationDescription.slice(0, 180)}`,
        "Reference Images: View in Admin Panel",
        "Action Required: Review and prepare quotation.",
      ].join("\n"),
      customRequestId: params.requestId,
    }),
  ]);
}

export async function notifyCustomOrderQuotationSent(params: {
  requestId: string;
  requestNumber: string;
  customerName: string;
  customerEmail: string;
  productName: string;
  quantity: number;
  quotationAmount: number;
  estimatedProductionDays: number;
  validUntil: string;
  quotationNotes?: string | null;
  approvalUrl: string;
}) {
  await dispatchResendEmail({
    idempotencyKey: buildNotificationIdempotencyKey(
      "custom_order_quotation_sent",
      "email",
      "customer",
      params.requestId,
      String(params.quotationAmount)
    ),
    eventType: "custom_order_quotation_sent",
    recipientType: "customer",
    to: params.customerEmail,
    subject: `Your Custom Order Quotation (${params.requestNumber}) — Kauseyah`,
    html: `<p>Dear ${escapeHtml(params.customerName)},</p>
      <p>We have prepared your custom order quotation for <strong>${escapeHtml(params.productName)}</strong> (Qty: ${params.quantity}).</p>
      <p><strong>Quoted Amount:</strong> ₹${params.quotationAmount.toLocaleString("en-IN")}<br/>
      <strong>Estimated Production Time:</strong> ${params.estimatedProductionDays} days<br/>
      <strong>Valid Until:</strong> ${new Date(params.validUntil).toLocaleDateString("en-IN")}</p>
      ${params.quotationNotes ? `<p><strong>Terms &amp; Notes:</strong> ${escapeHtml(params.quotationNotes)}</p>` : ""}
      <p><a href="${params.approvalUrl}">Review &amp; Approve Quotation</a></p>`,
    customRequestId: params.requestId,
  });
}

/**
 * Dispatches admin & customer notifications when a customer approves or declines a quotation.
 * Strictly excludes internal admin notes and private reference image URLs.
 */
export async function notifyQuotationDecision(params: {
  requestId: string;
  requestNumber: string;
  customerName: string;
  customerEmail: string;
  productName: string;
  quantity: number;
  quotationAmount?: number | null;
  decision: "approve" | "reject";
}) {
  const isApproved = params.decision === "approve";
  const eventType: NotificationEventType = isApproved
    ? "custom_order_quotation_approved"
    : "custom_order_quotation_rejected";

  const amountText = params.quotationAmount
    ? `₹${Number(params.quotationAmount).toLocaleString("en-IN")}`
    : "As quoted";

  await Promise.allSettled([
    dispatchResendEmail({
      idempotencyKey: buildNotificationIdempotencyKey(
        eventType,
        "email",
        "admin",
        params.requestId
      ),
      eventType,
      recipientType: "admin",
      to: getAdminEmailRecipient(),
      subject: isApproved
        ? `Quotation Approved by Customer: ${params.requestNumber}`
        : `Quotation Declined by Customer: ${params.requestNumber}`,
      html: `<p>Customer <strong>${escapeHtml(params.customerName)}</strong> has <strong>${isApproved ? "APPROVED" : "DECLINED"}</strong> the quotation for custom request <strong>${escapeHtml(params.requestNumber)}</strong>.</p>
        <p><strong>Product:</strong> ${escapeHtml(params.productName)} (Qty: ${params.quantity})<br/>
        <strong>Quoted Amount:</strong> ${escapeHtml(amountText)}</p>
        <p>Please review in the Kauseyah Admin Panel.</p>`,
      customRequestId: params.requestId,
    }),
    dispatchResendEmail({
      idempotencyKey: buildNotificationIdempotencyKey(
        eventType,
        "email",
        "customer",
        params.requestId
      ),
      eventType,
      recipientType: "customer",
      to: params.customerEmail,
      subject: isApproved
        ? `Quotation Approval Confirmed (${params.requestNumber}) — Kauseyah`
        : `Quotation Response Recorded (${params.requestNumber}) — Kauseyah`,
      html: isApproved
        ? `<p>Dear ${escapeHtml(params.customerName)},</p>
          <p>Thank you for approving the quotation (${escapeHtml(amountText)}) for <strong>${escapeHtml(params.productName)}</strong> (Ref: ${escapeHtml(params.requestNumber)}).</p>
          <p>Our team will follow up with the next steps once payment policy confirmation is ready.</p>`
        : `<p>Dear ${escapeHtml(params.customerName)},</p>
          <p>We have recorded that you declined the quotation for <strong>${escapeHtml(params.productName)}</strong> (Ref: ${escapeHtml(params.requestNumber)}). Please contact us if you would like a revised quote.</p>`,
      customRequestId: params.requestId,
    }),
    dispatchWhatsApp({
      idempotencyKey: buildNotificationIdempotencyKey(
        eventType,
        "whatsapp",
        "admin",
        params.requestId
      ),
      eventType,
      recipientType: "admin",
      to: process.env.WHATSAPP_ADMIN_NUMBER?.trim() || "",
      text: [
        isApproved ? "QUOTATION APPROVED BY CUSTOMER" : "QUOTATION DECLINED BY CUSTOMER",
        `Request ID: #${params.requestNumber}`,
        `Customer: ${params.customerName}`,
        `Product: ${params.productName} (Qty: ${params.quantity})`,
        `Amount: ${amountText}`,
        "Action: Review in Kauseyah Admin Panel.",
      ].join("\n"),
      customRequestId: params.requestId,
    }),
  ]);
}

export async function notifyOrderStatusChanged(params: {
  orderId: string;
  customerEmail?: string | null;
  customerName?: string | null;
  previousStatus: string;
  newStatus: string;
}) {
  const eventMap: Record<string, NotificationEventType> = {
    manufacturing: "pre_order_manufacturing_started",
    ready_for_dispatch: "pre_order_ready_for_dispatch",
    shipped: "order_shipped",
    delivered: "order_delivered",
  };
  const eventType = eventMap[params.newStatus] || "order_status_changed";
  const shortId = params.orderId.split("-")[0].toUpperCase();

  if (params.customerEmail) {
    await dispatchResendEmail({
      idempotencyKey: buildNotificationIdempotencyKey(
        eventType,
        "email",
        "customer",
        params.orderId,
        params.newStatus
      ),
      eventType,
      recipientType: "customer",
      to: params.customerEmail,
      subject: `Order #${shortId} Update: ${params.newStatus.replace(/_/g, " ").toUpperCase()} — Kauseyah`,
      html: `<p>Dear ${escapeHtml(params.customerName || "Valued Patron")},</p>
        <p>Your Kauseyah order <strong>#${shortId}</strong> has been updated from <strong>${escapeHtml(params.previousStatus)}</strong> to <strong>${escapeHtml(params.newStatus.replace(/_/g, " "))}</strong>.</p>`,
      orderId: params.orderId,
    });
  }
}

/**
 * Durable retry worker for failed or stale-pending notification logs.
 * Uses claim_failed_order_notifications RPC (FOR UPDATE SKIP LOCKED).
 */
export async function processPendingNotificationRetries(batchSize = 20) {
  const admin = getAdminClientSafe();
  if (!admin) {
    return { processed: 0, sent: 0, failed: 0, error: "Supabase admin client unavailable." };
  }

  const { data: claimedRows, error: claimErr } = await admin.rpc(
    "claim_failed_order_notifications",
    {
      p_batch_size: batchSize,
      p_lock_seconds: 60,
    }
  );

  if (claimErr) {
    return { processed: 0, sent: 0, failed: 0, error: claimErr.message };
  }

  const rows: any[] = Array.isArray(claimedRows) ? claimedRows : [];
  let sentCount = 0;
  let failedCount = 0;

  for (const row of rows) {
    const nextAttempts = Number(row.attempts || 0) + 1;
    const maxAttempts = Number(row.max_attempts || DEFAULT_MAX_NOTIFICATION_ATTEMPTS);

    if (row.channel === "whatsapp") {
      const text = row.payload?.text || "";
      const res = await sendWhatsAppCloudMessage({ to: row.recipient, text });
      await finalizeNotificationSlot({
        idempotencyKey: row.idempotency_key,
        status: res.status,
        nextAttempts,
        maxAttempts,
        providerMessageId: res.messageId || null,
        errorMessage: res.error || null,
      });
      if (res.success) sentCount++;
      else failedCount++;
    } else if (row.channel === "email") {
      const apiKey = process.env.RESEND_API_KEY?.trim();
      if (!apiKey || !row.payload?.subject || !row.payload?.html) {
        await finalizeNotificationSlot({
          idempotencyKey: row.idempotency_key,
          status: "failed",
          nextAttempts,
          maxAttempts,
          errorMessage: !apiKey
            ? "RESEND_API_KEY is not configured."
            : "Missing retry email payload.",
        });
        failedCount++;
        continue;
      }

      try {
        const resend = new Resend(apiKey);
        const { data, error } = await resend.emails.send({
          from: getFromEmail(),
          to: [row.recipient],
          subject: row.payload.subject,
          html: row.payload.html,
        });
        if (error) {
          await finalizeNotificationSlot({
            idempotencyKey: row.idempotency_key,
            status: "failed",
            nextAttempts,
            maxAttempts,
            errorMessage: error.message,
          });
          failedCount++;
        } else {
          await finalizeNotificationSlot({
            idempotencyKey: row.idempotency_key,
            status: "sent",
            nextAttempts,
            maxAttempts,
            providerMessageId: data?.id || null,
          });
          sentCount++;
        }
      } catch (err: any) {
        await finalizeNotificationSlot({
          idempotencyKey: row.idempotency_key,
          status: "failed",
          nextAttempts,
          maxAttempts,
          errorMessage: err?.message || "Email retry exception",
        });
        failedCount++;
      }
    }
  }

  return { processed: rows.length, sent: sentCount, failed: failedCount };
}

export async function getNotificationSystemStatus() {
  const wa = getWhatsAppConfigStatus();
  const emailConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
  const adminEmail = getAdminEmailRecipient();

  let recentLogs: any[] = [];
  const admin = getAdminClientSafe();
  if (admin) {
    try {
      const { data } = await admin
        .from("order_notification_logs")
        .select("id, event_type, channel, recipient_type, status, attempts, error_message, created_at")
        .order("created_at", { ascending: false })
        .limit(10);
      recentLogs = data || [];
    } catch {
      recentLogs = [];
    }
  }

  return {
    emailConfigured,
    adminEmail,
    whatsappConfigured: wa.configured,
    whatsappHasAdminNumber: wa.hasAdminNumber,
    whatsappMaskedAdminNumber: wa.maskedAdminNumber,
    whatsappApiVersion: wa.apiVersion,
    recentLogs,
  };
}
