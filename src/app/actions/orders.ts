"use server";

import { createClient } from "@/utils/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { isValidOrderStatusTransition } from "@/lib/order-management-schemas";
import { notifyOrderStatusChanged } from "@/lib/notifications";
import type { ProductOrderType } from "@/types";

export async function updateOrderStatus(orderId: string, formData: FormData) {
  const status = (formData.get("order_status") as string)?.trim();
  const paymentStatus = (formData.get("payment_status") as string)?.trim();
  const productionStatus = (formData.get("production_status") as string)?.trim() || null;
  const estimatedDispatchAt = (formData.get("estimated_dispatch_at") as string)?.trim() || null;
  const adminNotes = (formData.get("admin_notes") as string)?.trim() || null;

  const supabaseAuth = await createClient();
  const {
    data: { user },
  } = await supabaseAuth.auth.getUser();

  if (!user) {
    return { error: "Unauthorized" };
  }

  const { data: roleData } = await supabaseAuth
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .single();

  if (roleData?.role !== "admin") {
    return { error: "Unauthorized. Admin privileges required." };
  }

  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // Fetch current order to validate transition & preserve previous status
  let currentOrder: any = null;
  const fullFetch = await supabaseAdmin
    .from("orders")
    .select("id, order_status, payment_status, order_type, shipping_address")
    .eq("id", orderId)
    .maybeSingle();

  if (fullFetch.error && fullFetch.error.message.toLowerCase().includes("order_type")) {
    const legacyFetch = await supabaseAdmin
      .from("orders")
      .select("id, order_status, payment_status, shipping_address")
      .eq("id", orderId)
      .maybeSingle();
    currentOrder = legacyFetch.data;
  } else {
    currentOrder = fullFetch.data;
  }

  if (!currentOrder) {
    return { error: "Order not found." };
  }

  const orderType: ProductOrderType | "mixed" =
    currentOrder.order_type === "pre_order" ||
    currentOrder.order_type === "custom_order" ||
    currentOrder.order_type === "mixed"
      ? currentOrder.order_type
      : "buy_now";

  if (
    status &&
    !isValidOrderStatusTransition(orderType, currentOrder.order_status, status)
  ) {
    return {
      error: `Invalid status transition from "${currentOrder.order_status}" to "${status}" for ${orderType} order.`,
    };
  }

  const baseUpdate: Record<string, any> = {
    order_status: status || currentOrder.order_status,
    payment_status: paymentStatus || currentOrder.payment_status,
  };

  const extendedUpdate: Record<string, any> = {
    ...baseUpdate,
    production_status: productionStatus,
    estimated_dispatch_at: estimatedDispatchAt ? new Date(estimatedDispatchAt).toISOString() : null,
    admin_notes: adminNotes,
  };

  let { error } = await supabaseAdmin
    .from("orders")
    .update(extendedUpdate)
    .eq("id", orderId);

  if (
    error &&
    (error.message.toLowerCase().includes("production_status") ||
      error.message.toLowerCase().includes("admin_notes") ||
      error.message.toLowerCase().includes("schema cache"))
  ) {
    const legacyUpdate = await supabaseAdmin
      .from("orders")
      .update(baseUpdate)
      .eq("id", orderId);
    error = legacyUpdate.error;
  }

  if (error) {
    return { error: error.message };
  }

  // Record audit trail & notify customer (non-blocking)
  if (status && status !== currentOrder.order_status) {
    try {
      await supabaseAdmin.from("order_status_history").insert({
        order_id: orderId,
        previous_status: currentOrder.order_status,
        new_status: status,
        updated_by: user.id,
        updated_by_role: "admin",
        notes: adminNotes || `Updated by admin (${paymentStatus || currentOrder.payment_status})`,
      });
    } catch {
      // Non-blocking
    }

    try {
      await notifyOrderStatusChanged({
        orderId,
        customerEmail: currentOrder.shipping_address?.email || null,
        customerName: currentOrder.shipping_address?.name || null,
        previousStatus: currentOrder.order_status,
        newStatus: status,
      });
    } catch {
      // Non-blocking
    }
  }

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/dashboard");
  return { success: true };
}
