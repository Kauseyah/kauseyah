"use server";

import { createClient } from "@/utils/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import crypto from "crypto";
import { revalidatePath } from "next/cache";
import {
  customOrderRequestSchema,
  customOrderQuotationSchema,
  isValidCustomOrderTransition,
  ORDER_SYSTEM_POLICY_FLAGS,
} from "@/lib/order-management-schemas";
import {
  notifyNewCustomOrderRequest,
  notifyCustomOrderQuotationSent,
  notifyQuotationDecision,
} from "@/lib/notifications";
import type { CustomOrderStatus } from "@/types";

const ALLOWED_REFERENCE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_REFERENCE_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB

function getServiceAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

function formatCustomOrderSchemaError(message: string): string {
  const lower = message.toLowerCase();
  if (
    lower.includes("custom_order_requests") ||
    lower.includes("does not exist") ||
    lower.includes("schema cache")
  ) {
    return "Custom order database table is not initialized yet. Apply supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql after approval.";
  }
  return message;
}

/**
 * Validates file type and size server-side and returns a signed upload token
 * for the private `custom-order-references` bucket.
 */
export async function createCustomOrderReferenceUploadUrl(
  productId: string,
  fileName: string,
  fileType: string,
  fileSize: number
) {
  try {
    if (!productId || !/^[0-9a-f-]{36}$/i.test(productId)) {
      return { error: "Invalid product identifier." };
    }
    if (!fileSize || fileSize <= 0) {
      return { error: "Reference image file cannot be empty." };
    }
    if (fileSize > MAX_REFERENCE_IMAGE_BYTES) {
      return { error: "Reference image exceeds the 10MB limit." };
    }
    if (!ALLOWED_REFERENCE_IMAGE_TYPES.includes(fileType)) {
      return { error: "Unsupported image format. Please upload JPEG, PNG, or WebP." };
    }

    const adminClient = getServiceAdminClient();
    const { data: product, error: prodErr } = await adminClient
      .from("products")
      .select("id, status, allow_reference_image")
      .eq("id", productId)
      .maybeSingle();

    if (prodErr) {
      // Fallback if Phase 2 column allow_reference_image is not yet applied
      const { data: fallbackProd } = await adminClient
        .from("products")
        .select("id, status")
        .eq("id", productId)
        .maybeSingle();
      if (!fallbackProd || fallbackProd.status !== "published") {
        return { error: "Product not found or unavailable for customization." };
      }
    } else if (!product || product.status !== "published") {
      return { error: "Product not found or unavailable for customization." };
    } else if (product.allow_reference_image === false) {
      return { error: "Reference image uploads are disabled for this product." };
    }

    const ext = fileName.split(".").pop()?.toLowerCase() || "jpg";
    const safeExt = ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";
    const randomPart = crypto.randomBytes(6).toString("hex");
    const path = `requests/${productId}/${Date.now()}_${randomPart}.${safeExt}`;

    const { data, error } = await adminClient.storage
      .from("custom-order-references")
      .createSignedUploadUrl(path);

    if (error || !data) {
      return {
        error: `Could not authorize reference upload: ${error?.message || "Storage bucket unavailable"}`,
      };
    }

    return {
      path: data.path,
      token: data.token,
    };
  } catch (err: any) {
    return { error: err?.message || "Failed to prepare reference image upload." };
  }
}

/**
 * Validates and persists a Custom Order Request without creating a paid order.
 */
export async function submitCustomOrderRequest(rawInput: unknown) {
  try {
    const parsed = customOrderRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message || "Please check all required customization fields.",
      };
    }

    const input = parsed.data;
    const adminClient = getServiceAdminClient();

    // Check optional authenticated customer session
    let customerId: string | null = null;
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      customerId = user?.id || null;
    } catch {
      customerId = null;
    }

    // Fetch authoritative product details
    const { data: product, error: prodError } = await adminClient
      .from("products")
      .select("id, name, status, order_type, custom_min_quantity, is_international_shipping_available")
      .eq("id", input.product_id)
      .maybeSingle();

    if (prodError) {
      return { error: formatCustomOrderSchemaError(prodError.message) };
    }
    if (!product || product.status !== "published") {
      return { error: "This product is not currently accepting customization requests." };
    }

    const minQty =
      typeof product.custom_min_quantity === "number" && product.custom_min_quantity >= 1
        ? product.custom_min_quantity
        : 1;
    if (input.quantity < minQty) {
      return { error: `Minimum customization quantity for this product is ${minQty}.` };
    }

    const destCountry = (input.destination_country || "IN").trim().toUpperCase();
    const isInternational = destCountry !== "IN" && destCountry !== "INDIA";
    if (isInternational && !product.is_international_shipping_available) {
      return {
        error: "International shipping is not available for this product.",
      };
    }

    // Generate unique request reference number
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomCode = crypto.randomBytes(2).toString("hex").toUpperCase();
    const requestNumber = `CUS-${dateStamp}-${randomCode}`;

    const { data: created, error: insertError } = await adminClient
      .from("custom_order_requests")
      .insert({
        request_number: requestNumber,
        customer_id: customerId,
        customer_name: input.customer_name,
        customer_email: input.customer_email.toLowerCase(),
        customer_phone: input.customer_phone,
        product_id: product.id,
        product_name_snapshot: product.name,
        quantity: input.quantity,
        customization_description: input.customization_description,
        preferred_size: input.preferred_size || null,
        preferred_color: input.preferred_color || null,
        preferred_design: input.preferred_design || null,
        preferred_material: input.preferred_material || null,
        other_specifications: input.other_specifications || null,
        reference_images: input.reference_images || [],
        destination_country: destCountry,
        is_international: isInternational,
        status: "request_received",
      })
      .select("id, request_number")
      .single();

    if (insertError || !created) {
      return {
        error: formatCustomOrderSchemaError(
          insertError?.message || "Failed to save custom order request."
        ),
      };
    }

    // Record initial status history (best-effort)
    try {
      await adminClient.from("order_status_history").insert({
        custom_request_id: created.id,
        previous_status: null,
        new_status: "request_received",
        updated_by: customerId,
        updated_by_role: "customer",
        notes: "Custom order request submitted via storefront.",
      });
    } catch {
      // Non-blocking
    }

    // Non-blocking Email & WhatsApp Notifications via central notification service
    try {
      await notifyNewCustomOrderRequest({
        requestId: created.id,
        requestNumber: created.request_number,
        customerName: input.customer_name,
        customerEmail: input.customer_email.toLowerCase(),
        customerPhone: input.customer_phone,
        productName: product.name,
        quantity: input.quantity,
        customizationDescription: input.customization_description,
      });
    } catch {
      // Never fail request submission if notifications fail
    }

    return {
      success: true,
      requestId: created.id,
      requestNumber: created.request_number,
    };
  } catch (err: any) {
    return { error: err?.message || "Unable to submit customization request." };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN CUSTOM ORDER & QUOTATION MANAGEMENT
// ─────────────────────────────────────────────────────────────────────────────

async function verifyAdminUser(): Promise<
  { authorized: true; userId: string } | { authorized: false; error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { authorized: false, error: "Unauthorized" };

  const { data: roleData } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .single();

  if (roleData?.role !== "admin") {
    return { authorized: false, error: "Unauthorized. Admin privileges required." };
  }

  return { authorized: true, userId: user.id };
}

export async function getAdminCustomOrderRequests(params?: {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const auth = await verifyAdminUser();
  if (!auth.authorized) return { error: auth.error, requests: [], total: 0 };

  const adminClient = getServiceAdminClient();
  const page = params?.page || 1;
  const limit = params?.limit || 15;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = adminClient
    .from("custom_order_requests")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (params?.status && params.status !== "all") {
    query = query.eq("status", params.status);
  }
  if (params?.search?.trim()) {
    const q = params.search.trim();
    query = query.or(
      `request_number.ilike.%${q}%,customer_name.ilike.%${q}%,customer_email.ilike.%${q}%,customer_phone.ilike.%${q}%,product_name_snapshot.ilike.%${q}%`
    );
  }

  const { data, count, error } = await query;
  if (error) {
    if (error.message.toLowerCase().includes("custom_order_requests")) {
      return { requests: [], total: 0, schemaMissing: true };
    }
    return { error: error.message, requests: [], total: 0 };
  }

  return { requests: data || [], total: count || 0 };
}

export async function getAdminCustomOrderById(id: string) {
  const auth = await verifyAdminUser();
  if (!auth.authorized) return { error: auth.error };

  const adminClient = getServiceAdminClient();
  const { data: req, error } = await adminClient
    .from("custom_order_requests")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return { error: formatCustomOrderSchemaError(error.message) };
  }
  if (!req) {
    return { error: "Custom order request not found." };
  }

  // Generate authorized 10-minute signed URLs for private reference images
  const signedImages: Array<{ path: string; signedUrl: string }> = [];
  if (Array.isArray(req.reference_images)) {
    for (const path of req.reference_images) {
      if (typeof path === "string" && path.trim()) {
        const { data: signed } = await adminClient.storage
          .from("custom-order-references")
          .createSignedUrl(path, 600);
        if (signed?.signedUrl) {
          signedImages.push({ path, signedUrl: signed.signedUrl });
        }
      }
    }
  }

  const { data: history } = await adminClient
    .from("order_status_history")
    .select("*")
    .eq("custom_request_id", id)
    .order("created_at", { ascending: false });

  return {
    request: req,
    signedImages,
    history: history || [],
  };
}

export async function sendCustomOrderQuotation(rawInput: unknown) {
  const auth = await verifyAdminUser();
  if (!auth.authorized) return { error: auth.error };

  const parsed = customOrderQuotationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid quotation input." };
  }

  const input = parsed.data;
  const adminClient = getServiceAdminClient();

  const { data: existing, error: fetchErr } = await adminClient
    .from("custom_order_requests")
    .select("id, request_number, status, customer_name, customer_email, product_name_snapshot, quantity")
    .eq("id", input.request_id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { error: "Custom order request not found." };
  }

  // Allow quotation from under_review or request_received (auto-move through review) or revising quotation_sent
  if (
    existing.status !== "request_received" &&
    existing.status !== "under_review" &&
    existing.status !== "quotation_sent"
  ) {
    return {
      error: `Cannot send quotation when request status is "${existing.status}".`,
    };
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

  const { error: updateErr } = await adminClient
    .from("custom_order_requests")
    .update({
      status: "quotation_sent",
      quotation_amount: input.quotation_amount,
      quotation_valid_until: input.quotation_valid_until,
      estimated_production_days: input.estimated_production_days,
      quotation_notes: input.quotation_notes || null,
      admin_notes: input.admin_notes || null,
      approval_token_hash: tokenHash,
      approval_token_expires_at: input.quotation_valid_until,
    })
    .eq("id", existing.id);

  if (updateErr) {
    return { error: updateErr.message };
  }

  try {
    await adminClient.from("order_status_history").insert({
      custom_request_id: existing.id,
      previous_status: existing.status,
      new_status: "quotation_sent",
      updated_by: auth.userId,
      updated_by_role: "admin",
      notes: `Quotation sent for ₹${input.quotation_amount} (Est. ${input.estimated_production_days} days).`,
    });
  } catch {
    // Non-blocking
  }

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://kauseyah.com").replace(/\/$/, "");
  const approvalUrl = `${siteUrl}/custom-orders/approve?token=${encodeURIComponent(rawToken)}`;

  try {
    await notifyCustomOrderQuotationSent({
      requestId: existing.id,
      requestNumber: existing.request_number,
      customerName: existing.customer_name,
      customerEmail: existing.customer_email,
      productName: existing.product_name_snapshot,
      quantity: existing.quantity,
      quotationAmount: input.quotation_amount,
      estimatedProductionDays: input.estimated_production_days,
      validUntil: input.quotation_valid_until,
      quotationNotes: input.quotation_notes,
      approvalUrl,
    });
  } catch {
    // Non-blocking
  }

  revalidatePath("/admin/custom-orders");
  revalidatePath(`/admin/custom-orders/${existing.id}`);
  return { success: true, approvalUrl };
}

export async function updateCustomOrderRequestStatus(params: {
  requestId: string;
  nextStatus: CustomOrderStatus;
  adminNotes?: string;
}) {
  const auth = await verifyAdminUser();
  if (!auth.authorized) return { error: auth.error };

  const adminClient = getServiceAdminClient();
  const { data: existing, error: fetchErr } = await adminClient
    .from("custom_order_requests")
    .select("id, status, admin_notes")
    .eq("id", params.requestId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { error: "Custom order request not found." };
  }

  const currentStatus = existing.status as CustomOrderStatus;
  if (!isValidCustomOrderTransition(currentStatus, params.nextStatus)) {
    return {
      error: `Invalid transition from "${currentStatus}" to "${params.nextStatus}".`,
    };
  }

  const { error: updateErr } = await adminClient
    .from("custom_order_requests")
    .update({
      status: params.nextStatus,
      admin_notes: params.adminNotes !== undefined ? params.adminNotes : existing.admin_notes,
    })
    .eq("id", existing.id);

  if (updateErr) return { error: updateErr.message };

  try {
    await adminClient.from("order_status_history").insert({
      custom_request_id: existing.id,
      previous_status: currentStatus,
      new_status: params.nextStatus,
      updated_by: auth.userId,
      updated_by_role: "admin",
      notes: params.adminNotes || `Status updated to ${params.nextStatus}`,
    });
  } catch {
    // Non-blocking
  }

  revalidatePath("/admin/custom-orders");
  revalidatePath(`/admin/custom-orders/${existing.id}`);
  revalidatePath("/admin/dashboard");
  return { success: true };
}

/**
 * Customer-facing quotation lookup by raw approval token.
 * Strictly strips `admin_notes` and `approval_token_hash`.
 */
export async function getQuotationByApprovalToken(rawToken: string) {
  if (!rawToken || rawToken.trim().length < 20) {
    return { error: "Invalid quotation approval link." };
  }

  const tokenHash = crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
  const adminClient = getServiceAdminClient();

  const { data: req, error } = await adminClient
    .from("custom_order_requests")
    .select(
      "id, request_number, customer_name, product_name_snapshot, quantity, customization_description, status, quotation_amount, quotation_currency, quotation_valid_until, estimated_production_days, quotation_notes, approval_token_expires_at"
    )
    .eq("approval_token_hash", tokenHash)
    .maybeSingle();

  if (error) return { error: formatCustomOrderSchemaError(error.message) };
  if (!req) return { error: "This quotation link is invalid or has already been used." };
  if (req.status !== "quotation_sent") {
    return { error: `This quotation is no longer pending approval (status: ${req.status}).` };
  }
  if (
    req.approval_token_expires_at &&
    new Date(req.approval_token_expires_at).getTime() < Date.now()
  ) {
    return { error: "This quotation approval link has expired." };
  }

  return { quotation: req };
}

/**
 * Customer approves or rejects a quotation using a single-use expiring token.
 * Does NOT create a paid order automatically.
 */
export async function respondToQuotation(params: {
  rawToken: string;
  decision: "approve" | "reject";
}) {
  const lookup = await getQuotationByApprovalToken(params.rawToken);
  if (lookup.error || !lookup.quotation) {
    return { error: lookup.error || "Invalid quotation token." };
  }

  const q = lookup.quotation;
  const nextStatus: CustomOrderStatus =
    params.decision === "approve" ? "customer_approved" : "rejected";

  const adminClient = getServiceAdminClient();
  // Single-use guarantee: clear approval_token_hash only when status is still quotation_sent
  const { data: updated, error: updateErr } = await adminClient
    .from("custom_order_requests")
    .update({
      status: nextStatus,
      approval_token_hash: null,
      customer_approved_at: params.decision === "approve" ? new Date().toISOString() : null,
    })
    .eq("id", q.id)
    .eq("status", "quotation_sent")
    .select("id, request_number, status, customer_email")
    .maybeSingle();

  if (updateErr || !updated) {
    return { error: "Quotation was already processed or could not be updated." };
  }

  try {
    await adminClient.from("order_status_history").insert({
      custom_request_id: q.id,
      previous_status: "quotation_sent",
      new_status: nextStatus,
      updated_by: null,
      updated_by_role: "customer",
      notes:
        params.decision === "approve"
          ? "Customer approved quotation via secure link."
          : "Customer declined quotation via secure link.",
    });
  } catch {
    // Non-blocking
  }

  // Phase 8.1: Notify admin + customer on quotation decision (never expose admin_notes or private URLs)
  try {
    await notifyQuotationDecision({
      requestId: q.id,
      requestNumber: q.request_number,
      customerName: q.customer_name,
      customerEmail: updated.customer_email || "",
      productName: q.product_name_snapshot,
      quantity: q.quantity,
      quotationAmount: q.quotation_amount,
      decision: params.decision,
    });
  } catch {
    // Non-blocking
  }

  revalidatePath("/admin/custom-orders");
  revalidatePath(`/admin/custom-orders/${q.id}`);
  return { success: true, status: nextStatus, requestNumber: q.request_number };
}

/**
 * Idempotent backend conversion path from an approved Custom Order Request into an Order.
 * Safely gated until the client approves Custom Order payment policy.
 */
export async function convertApprovedCustomRequestToOrder(requestId: string) {
  const auth = await verifyAdminUser();
  if (!auth.authorized) return { error: auth.error };

  const adminClient = getServiceAdminClient();
  const { data: req, error: fetchErr } = await adminClient
    .from("custom_order_requests")
    .select("*")
    .eq("id", requestId)
    .maybeSingle();

  if (fetchErr || !req) {
    return { error: "Custom order request not found." };
  }

  if (req.linked_order_id) {
    return {
      success: true,
      orderId: req.linked_order_id,
      alreadyConverted: true,
    };
  }

  if (req.status !== "customer_approved" && req.status !== "confirmed") {
    return {
      error: `Request must be customer_approved before order conversion (current status: ${req.status}).`,
    };
  }

  if (ORDER_SYSTEM_POLICY_FLAGS.customOrderPaymentPolicy === "unapproved") {
    return {
      error:
        "Custom Order payment policy is pending final client approval. Conversion to a paid order remains disabled until policy activation.",
    };
  }

  if (!req.quotation_amount || Number(req.quotation_amount) <= 0) {
    return { error: "Approved quotation amount is missing." };
  }

  const { data: createdOrder, error: orderErr } = await adminClient
    .from("orders")
    .insert({
      user_id: req.customer_id || null,
      order_status: "confirmed",
      order_type: "custom_order",
      shipping_scope: req.is_international ? "international" : "domestic",
      destination_country: req.destination_country || "IN",
      payment_policy: ORDER_SYSTEM_POLICY_FLAGS.customOrderPaymentPolicy,
      payment_status: "pending",
      subtotal: Number(req.quotation_amount),
      shipping_charge: 0,
      total_amount: Number(req.quotation_amount),
      custom_request_id: req.id,
      shipping_address: {
        name: req.customer_name,
        phone: req.customer_phone,
        country: req.destination_country || "IN",
      },
    })
    .select("id")
    .single();

  if (orderErr || !createdOrder) {
    return { error: orderErr?.message || "Failed to convert custom request into order." };
  }

  await adminClient.from("order_items").insert({
    order_id: createdOrder.id,
    product_id: req.product_id,
    quantity: req.quantity,
    price_at_time: Number(req.quotation_amount) / Math.max(1, req.quantity),
    order_type: "custom_order",
    is_international_shipping_available: Boolean(req.is_international),
    customization_snapshot: {
      request_number: req.request_number,
      customization_description: req.customization_description,
      preferred_size: req.preferred_size,
      preferred_color: req.preferred_color,
      preferred_design: req.preferred_design,
      preferred_material: req.preferred_material,
    },
  });

  await adminClient
    .from("custom_order_requests")
    .update({ linked_order_id: createdOrder.id, status: "payment_pending" })
    .eq("id", req.id);

  revalidatePath("/admin/orders");
  revalidatePath("/admin/custom-orders");
  revalidatePath(`/admin/custom-orders/${req.id}`);
  return { success: true, orderId: createdOrder.id };
}
