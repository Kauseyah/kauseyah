/**
 * Phase 8.1 — Notification Hardening & Reliability Test Suite
 * Uses controlled fetch mocks & in-memory DB state (no live emails, WhatsApp messages, or remote DB calls).
 * Run with: npx tsx --test tests/notifications-hardening.test.ts
 */

import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  buildNotificationIdempotencyKey,
  computeNextRetryAt,
  isPermanentNotificationFailure,
  DEFAULT_MAX_NOTIFICATION_ATTEMPTS,
  notifyNewOrderReceived,
  notifyQuotationDecision,
  processPendingNotificationRetries,
} from "../src/lib/notifications";
import { sendWhatsAppCloudMessage } from "../src/lib/whatsapp";

interface MockNotificationRow {
  id: string;
  event_type: string;
  channel: "email" | "whatsapp";
  recipient: string;
  idempotency_key: string;
  status: "pending" | "sent" | "failed" | "exhausted" | "skipped_unconfigured";
  provider_message_id: string | null;
  error_details: string | null;
  attempts: number;
  max_attempts: number;
  next_retry_at: string | null;
  locked_until: string | null;
  is_permanent_failure: boolean;
  completed_at: string | null;
  last_attempt_at: string;
  created_at: string;
  payload: Record<string, unknown>;
}

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };

function createMockBackend() {
  const rows = new Map<string, MockNotificationRow>();
  let idCounter = 1;
  let forceClaimDbError = false;
  let emailShouldFail = false;
  let emailPermanentFail = false;
  let whatsappShouldFail = false;
  const sentEmails: Array<{ to: string[]; subject: string; html: string }> = [];
  const sentWhatsApps: Array<{ to: string; body: string }> = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method || "GET").toUpperCase();
    const bodyText = typeof init?.body === "string" ? init.body : "";
    const parsedBody = bodyText ? JSON.parse(bodyText) : {};

    // 1. Supabase RPC: claim_order_notification
    if (url.includes("/rest/v1/rpc/claim_order_notification")) {
      if (forceClaimDbError) {
        return new Response(JSON.stringify({ message: "simulated db connection failure" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }

      const key = parsedBody.p_idempotency_key as string;
      const nowMs = Date.now();
      const existing = rows.get(key);

      if (!existing) {
        const row: MockNotificationRow = {
          id: `notif-${idCounter++}`,
          event_type: parsedBody.p_event_type,
          channel: parsedBody.p_channel,
          recipient: parsedBody.p_recipient,
          idempotency_key: key,
          status: "pending",
          provider_message_id: null,
          error_details: null,
          attempts: 0,
          max_attempts: parsedBody.p_max_attempts ?? DEFAULT_MAX_NOTIFICATION_ATTEMPTS,
          next_retry_at: null,
          locked_until: new Date(nowMs + (parsedBody.p_lock_seconds ?? 60) * 1000).toISOString(),
          is_permanent_failure: false,
          completed_at: null,
          last_attempt_at: new Date(nowMs).toISOString(),
          created_at: new Date(nowMs).toISOString(),
          payload: parsedBody.p_payload ?? {},
        };
        rows.set(key, row);
        return new Response(
          JSON.stringify([{ claimed: true, reason: "new_claim", notification_id: row.id, current_attempts: row.attempts }]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (existing.status === "sent" || existing.status === "exhausted" || existing.is_permanent_failure) {
        return new Response(
          JSON.stringify([{ claimed: false, reason: `already_${existing.status}`, notification_id: existing.id, current_attempts: existing.attempts }]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      const lockExpired = !existing.locked_until || new Date(existing.locked_until).getTime() <= nowMs;
      if (existing.status === "pending" && !lockExpired) {
        return new Response(
          JSON.stringify([{ claimed: false, reason: "in_flight_locked", notification_id: existing.id, current_attempts: existing.attempts }]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (existing.attempts >= existing.max_attempts) {
        existing.status = "exhausted";
        return new Response(
          JSON.stringify([{ claimed: false, reason: "exhausted", notification_id: existing.id, current_attempts: existing.attempts }]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      // Reclaim stale pending or retryable failed
      existing.status = "pending";
      existing.locked_until = new Date(nowMs + (parsedBody.p_lock_seconds ?? 60) * 1000).toISOString();
      existing.last_attempt_at = new Date(nowMs).toISOString();
      return new Response(
        JSON.stringify([{ claimed: true, reason: "reclaimed", notification_id: existing.id, current_attempts: existing.attempts }]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    // 2. Supabase RPC: claim_failed_order_notifications
    if (url.includes("/rest/v1/rpc/claim_failed_order_notifications")) {
      const nowMs = Date.now();
      const limit = parsedBody.p_batch_size ?? 20;
      const claimed: MockNotificationRow[] = [];

      for (const row of rows.values()) {
        if (claimed.length >= limit) break;
        const lockExpired = !row.locked_until || new Date(row.locked_until).getTime() <= nowMs;
        const dueFailed =
          row.status === "failed" &&
          !row.is_permanent_failure &&
          row.attempts < row.max_attempts &&
          (!row.next_retry_at || new Date(row.next_retry_at).getTime() <= nowMs) &&
          lockExpired;
        const stalePending = row.status === "pending" && lockExpired;

        if (dueFailed || stalePending) {
          row.status = "pending";
          row.locked_until = new Date(nowMs + (parsedBody.p_lock_seconds ?? 60) * 1000).toISOString();
          row.last_attempt_at = new Date(nowMs).toISOString();
          claimed.push({ ...row });
        }
      }

      return new Response(JSON.stringify(claimed), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 3. Supabase table PATCH /rest/v1/order_notification_logs
    if (url.includes("/rest/v1/order_notification_logs") && method === "PATCH") {
      const keyMatch = url.match(/idempotency_key=eq\.([^&]+)/);
      const targetKey = keyMatch ? decodeURIComponent(keyMatch[1]) : undefined;
      if (targetKey && rows.has(targetKey)) {
        Object.assign(rows.get(targetKey)!, parsedBody);
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 4. Resend Email API
    if (url.includes("api.resend.com/emails")) {
      if (emailPermanentFail) {
        return new Response(JSON.stringify({ message: "Invalid email address", name: "validation_error" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (emailShouldFail) {
        return new Response(JSON.stringify({ message: "Resend temporary 503 outage", name: "application_error" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }
      sentEmails.push({
        to: Array.isArray(parsedBody.to) ? parsedBody.to : [parsedBody.to],
        subject: parsedBody.subject,
        html: parsedBody.html,
      });
      return new Response(JSON.stringify({ id: `re_mock_${sentEmails.length}` }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 5. WhatsApp Cloud API
    if (url.includes("graph.facebook.com")) {
      if (whatsappShouldFail) {
        return new Response(JSON.stringify({ error: { message: "WhatsApp temporary gateway error" } }), {
          status: 502,
          headers: { "Content-Type": "application/json" },
        });
      }
      sentWhatsApps.push({
        to: parsedBody.to,
        body: parsedBody.text?.body || "",
      });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.mock_${sentWhatsApps.length}` }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: `Unexpected mocked fetch URL: ${url}` }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  };

  return {
    rows,
    mockFetch,
    get sentEmails() {
      return sentEmails;
    },
    get sentWhatsApps() {
      return sentWhatsApps;
    },
    setForceClaimDbError(val: boolean) {
      forceClaimDbError = val;
    },
    setEmailShouldFail(val: boolean) {
      emailShouldFail = val;
    },
    setEmailPermanentFail(val: boolean) {
      emailPermanentFail = val;
    },
    setWhatsAppShouldFail(val: boolean) {
      whatsappShouldFail = val;
    },
  };
}

function makeOrderPayload(overrides: {
  orderId: string;
  orderType: "buy_now" | "pre_order" | "mixed" | "custom_order";
  email: string;
  name: string;
  productName: string;
  totalAmount: number;
}) {
  return {
    orderId: overrides.orderId,
    orderType: overrides.orderType,
    shippingScope: "domestic" as const,
    orderData: {
      email: overrides.email,
      shipping_name: overrides.name,
      shipping_phone: "+919876543210",
      shipping_address: "123 Craft Lane",
      shipping_city: "New Delhi",
      shipping_state: "Delhi",
      shipping_pincode: "110001",
      total_amount: overrides.totalAmount,
      payment_method: "razorpay",
      payment_status: "paid",
    },
    verifiedCartItems: [
      {
        product: { name: overrides.productName, price: overrides.totalAmount },
        quantity: 1,
        price: overrides.totalAmount,
      },
    ],
  };
}

describe("Phase 8.1 Notification Hardening & Reliability", () => {
  let backend: ReturnType<typeof createMockBackend>;

  beforeEach(() => {
    backend = createMockBackend();
    globalThis.fetch = backend.mockFetch;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock-project.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "mock-service-role-key";
    process.env.RESEND_API_KEY = "re_mock_key";
    process.env.ADMIN_ORDER_NOTIFICATION_EMAIL = "admin@kauseyah.in";
    process.env.WHATSAPP_ACCESS_TOKEN = "mock-wa-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "123456789";
    process.env.WHATSAPP_ADMIN_NUMBER = "919876543210";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  it("prevents duplicate dispatches under concurrent notification requests (atomic claim)", async () => {
    const orderParams = makeOrderPayload({
      orderId: "ord-concurrent-1",
      orderType: "pre_order",
      email: "aarav@example.com",
      name: "Aarav Sharma",
      productName: "Handloom Shawl",
      totalAmount: 4500,
    });

    await Promise.all([
      notifyNewOrderReceived(orderParams),
      notifyNewOrderReceived(orderParams),
    ]);

    assert.equal(backend.sentEmails.length, 2, "Only 1 admin email + 1 customer email should be sent");
    assert.equal(backend.sentWhatsApps.length, 1, "Only 1 admin WhatsApp should be sent");
  });

  it("allows separate notifications with different idempotency keys", async () => {
    const key1 = buildNotificationIdempotencyKey("new_buy_now_order", "email", "admin", "ord-1");
    const key2 = buildNotificationIdempotencyKey("new_buy_now_order", "email", "admin", "ord-2");
    assert.notEqual(key1, key2);

    await notifyNewOrderReceived(
      makeOrderPayload({
        orderId: "ord-diff-1",
        orderType: "buy_now",
        email: "meera@example.com",
        name: "Meera",
        productName: "Basket",
        totalAmount: 1200,
      })
    );

    await notifyNewOrderReceived(
      makeOrderPayload({
        orderId: "ord-diff-2",
        orderType: "buy_now",
        email: "kabir@example.com",
        name: "Kabir",
        productName: "Clutch",
        totalAmount: 1800,
      })
    );

    assert.equal(backend.sentEmails.length, 4);
    assert.equal(backend.sentWhatsApps.length, 2);
  });

  it("fails closed when database claim fails (does not silently send duplicate notifications)", async () => {
    backend.setForceClaimDbError(true);

    await notifyNewOrderReceived(
      makeOrderPayload({
        orderId: "ord-dbfail-1",
        orderType: "buy_now",
        email: "riya@example.com",
        name: "Riya",
        productName: "Stole",
        totalAmount: 2500,
      })
    );

    assert.equal(backend.sentEmails.length, 0);
    assert.equal(backend.sentWhatsApps.length, 0);
  });

  it("schedules exponential backoff retry on transient API failure and isolates Email vs WhatsApp failures", async () => {
    backend.setEmailShouldFail(true);

    await notifyNewOrderReceived(
      makeOrderPayload({
        orderId: "ord-retry-1",
        orderType: "buy_now",
        email: "dev@example.com",
        name: "Dev",
        productName: "Mat",
        totalAmount: 900,
      })
    );

    // Email failed, but WhatsApp still succeeded independently!
    assert.equal(backend.sentEmails.length, 0);
    assert.equal(backend.sentWhatsApps.length, 1);

    // Seed an email row with payload for retry worker
    const emailRetryKey = buildNotificationIdempotencyKey("custom_order_quotation_sent", "email", "customer", "req-retry-1");
    backend.rows.set(emailRetryKey, {
      id: "notif-email-retry-1",
      event_type: "custom_order_quotation_sent",
      channel: "email",
      recipient: "dev@example.com",
      idempotency_key: emailRetryKey,
      status: "failed",
      provider_message_id: null,
      error_details: "Resend temporary 503 outage",
      attempts: 1,
      max_attempts: 5,
      next_retry_at: new Date(Date.now() - 1000).toISOString(),
      locked_until: null,
      is_permanent_failure: false,
      completed_at: null,
      last_attempt_at: new Date(Date.now() - 60_000).toISOString(),
      created_at: new Date(Date.now() - 60_000).toISOString(),
      payload: { subject: "Retry Quotation", html: "<p>Quotation</p>" },
    });

    // Verify exponential backoff curve
    const t0 = 1_700_000_000_000;
    assert.equal(new Date(computeNextRetryAt(1, 60, t0)).getTime(), t0 + 60_000);
    assert.equal(new Date(computeNextRetryAt(2, 60, t0)).getTime(), t0 + 120_000);
    assert.equal(new Date(computeNextRetryAt(3, 60, t0)).getTime(), t0 + 240_000);
    assert.equal(new Date(computeNextRetryAt(10, 60, t0)).getTime(), t0 + 3600_000, "Backoff should cap at 3600s");

    backend.setEmailShouldFail(false);

    const retrySummary = await processPendingNotificationRetries(20);
    assert.equal(retrySummary.processed, 1);
    assert.equal(retrySummary.sent, 1);
    assert.equal(backend.sentEmails.length, 1);
    assert.equal(backend.sentWhatsApps.length, 1, "Already sent WhatsApp must NOT be retried");

    // Second retry pass should find nothing due
    const secondPass = await processPendingNotificationRetries(20);
    assert.equal(secondPass.processed, 0);
  });

  it("reclaims stale pending records when lock expires", async () => {
    const key = buildNotificationIdempotencyKey("new_buy_now_order", "whatsapp", "admin", "ord-stale-1");
    backend.rows.set(key, {
      id: "notif-stale-1",
      event_type: "new_buy_now_order",
      channel: "whatsapp",
      recipient: "919876543210",
      idempotency_key: key,
      status: "pending",
      provider_message_id: null,
      error_details: null,
      attempts: 1,
      max_attempts: 5,
      next_retry_at: null,
      locked_until: new Date(Date.now() - 60_000).toISOString(), // expired lock
      is_permanent_failure: false,
      completed_at: null,
      last_attempt_at: new Date(Date.now() - 180_000).toISOString(),
      created_at: new Date(Date.now() - 180_000).toISOString(),
      payload: { text: "Recovered stale WhatsApp alert" },
    });

    const summary = await processPendingNotificationRetries(10);
    assert.equal(summary.processed, 1);
    assert.equal(summary.sent, 1);
    assert.equal(backend.sentWhatsApps.length, 1);
    assert.equal(backend.rows.get(key)?.status, "sent");
  });

  it("marks exhausted retries and stops retrying permanent failures", async () => {
    const keyExhaust = buildNotificationIdempotencyKey("new_buy_now_order", "whatsapp", "admin", "ord-exhaust-1");
    backend.rows.set(keyExhaust, {
      id: "notif-exhaust-1",
      event_type: "new_buy_now_order",
      channel: "whatsapp",
      recipient: "919876543210",
      idempotency_key: keyExhaust,
      status: "failed",
      provider_message_id: null,
      error_details: "Gateway timeout",
      attempts: 4, // 5th attempt hits max_attempts = 5
      max_attempts: 5,
      next_retry_at: new Date(Date.now() - 1000).toISOString(),
      locked_until: null,
      is_permanent_failure: false,
      completed_at: null,
      last_attempt_at: new Date(Date.now() - 60_000).toISOString(),
      created_at: new Date(Date.now() - 300_000).toISOString(),
      payload: { text: "Final attempt" },
    });

    backend.setWhatsAppShouldFail(true);
    const summary = await processPendingNotificationRetries(10);
    assert.equal(summary.processed, 1);
    assert.equal(summary.failed, 1);
    assert.equal(backend.rows.get(keyExhaust)?.status, "exhausted");

    // Permanent failure classification & non-retry
    assert.equal(isPermanentNotificationFailure("Invalid email address"), true);
    assert.equal(isPermanentNotificationFailure("Template does not exist"), true);
    assert.equal(isPermanentNotificationFailure("Resend temporary 503 outage"), false);

    // Verify permanent failure on email marks exhausted immediately
    backend.setEmailPermanentFail(true);
    const permKey = buildNotificationIdempotencyKey("custom_order_quotation_approved", "email", "customer", "req-perm-1");
    backend.rows.set(permKey, {
      id: "notif-perm-1",
      event_type: "custom_order_quotation_approved",
      channel: "email",
      recipient: "bad@invalid",
      idempotency_key: permKey,
      status: "failed",
      provider_message_id: null,
      error_details: "Initial error",
      attempts: 1,
      max_attempts: 5,
      next_retry_at: new Date(Date.now() - 1000).toISOString(),
      locked_until: null,
      is_permanent_failure: false,
      completed_at: null,
      last_attempt_at: new Date(Date.now() - 60_000).toISOString(),
      created_at: new Date(Date.now() - 60_000).toISOString(),
      payload: { subject: "Approved", html: "<p>Approved</p>" },
    });

    await processPendingNotificationRetries(10);
    const permRow = backend.rows.get(permKey);
    assert.equal(permRow?.is_permanent_failure, true);
    assert.equal(permRow?.status, "failed");
    assert.equal(permRow?.next_retry_at, null);

    // Permanent failure must never be picked up on subsequent retry passes
    const afterPermRetry = await processPendingNotificationRetries(10);
    assert.equal(afterPermRetry.processed, 0);
  });

  it("handles missing WhatsApp credentials gracefully and rejects invalid recipients", async () => {
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;

    const skipped = await sendWhatsAppCloudMessage({
      to: "919876543210",
      text: "Test message",
    });
    assert.equal(skipped.success, false);
    assert.equal(skipped.status, "skipped_unconfigured");

    process.env.WHATSAPP_ACCESS_TOKEN = "mock-wa-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "123456789";

    const invalid = await sendWhatsAppCloudMessage({
      to: "123",
      text: "Test message",
    });
    assert.equal(invalid.success, false);
    assert.equal(invalid.status, "failed");
  });

  it("wires quotation approval and rejection notifications without exposing admin notes or private URLs", async () => {
    await notifyQuotationDecision({
      requestId: "req-approve-1",
      requestNumber: "CUS-3001",
      customerName: "Priya",
      customerEmail: "priya@example.com",
      productName: "Bespoke Saree",
      quantity: 1,
      quotationAmount: 18500,
      decision: "approve",
    });

    await notifyQuotationDecision({
      requestId: "req-reject-2",
      requestNumber: "CUS-3002",
      customerName: "Rohan",
      customerEmail: "rohan@example.com",
      productName: "Custom Stole",
      quantity: 2,
      quotationAmount: 9500,
      decision: "reject",
    });

    assert.equal(backend.sentEmails.length, 4, "2 emails per decision (admin + customer)");
    assert.equal(backend.sentWhatsApps.length, 2, "1 admin WhatsApp per decision");

    const approvedKey = buildNotificationIdempotencyKey(
      "custom_order_quotation_approved",
      "email",
      "admin",
      "req-approve-1"
    );
    const rejectedKey = buildNotificationIdempotencyKey(
      "custom_order_quotation_rejected",
      "email",
      "admin",
      "req-reject-2"
    );
    assert.equal(backend.rows.get(approvedKey)?.status, "sent");
    assert.equal(backend.rows.get(rejectedKey)?.status, "sent");

    for (const email of backend.sentEmails) {
      assert.equal(email.html.includes("admin_notes"), false);
      assert.equal(email.html.includes("custom-order-references"), false);
    }
    for (const wa of backend.sentWhatsApps) {
      assert.equal(wa.body.includes("admin_notes"), false);
      assert.equal(wa.body.includes("custom-order-references"), false);
      assert.equal(wa.body.includes("http"), false, "WhatsApp alert must not leak private signed URLs");
    }
  });
});
