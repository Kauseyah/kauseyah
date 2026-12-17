import { z } from "zod";
import type {
  ProductOrderType,
  CustomOrderStatus,
  OrderStatus,
  PaymentPolicy,
} from "@/types";

// ─── Configurable Feature & Policy Gates ──────────────────────────────────────
// Unapproved payment & international shipping policies remain gated by default
// until explicitly approved by the client.
export const ORDER_SYSTEM_POLICY_FLAGS = {
  preOrderPaymentPolicy: "unapproved" as "unapproved" | PaymentPolicy,
  customOrderPaymentPolicy: "unapproved" as "unapproved" | PaymentPolicy,
  internationalCheckoutEnabled: false,
} as const;

// ─── Product Order & International Shipping Validation ────────────────────────

export const productOrderTypeEnum = z.enum(["buy_now", "pre_order", "custom_order"]);

export const productOrderConfigSchema = z
  .object({
    order_type: productOrderTypeEnum.default("buy_now"),
    is_international_shipping_available: z.boolean().default(false),
    pre_order_enabled: z.boolean().default(false),
    pre_order_manufacturing_days: z.number().int().min(1).max(365).nullable().optional(),
    pre_order_dispatch_days: z.number().int().min(1).max(365).nullable().optional(),
    pre_order_description: z.string().max(2000).nullable().optional(),
    custom_order_enabled: z.boolean().default(false),
    customization_instructions: z.string().max(4000).nullable().optional(),
    customization_options: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
    allow_reference_image: z.boolean().default(true),
    custom_min_quantity: z.number().int().min(1).max(10000).default(1),
    custom_estimated_production_days: z.number().int().min(1).max(365).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.order_type === "pre_order") {
      if (!val.pre_order_manufacturing_days || val.pre_order_manufacturing_days < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pre_order_manufacturing_days"],
          message: "Estimated manufacturing days (>= 1) is required for Pre-Order products.",
        });
      }
      if (!val.pre_order_dispatch_days || val.pre_order_dispatch_days < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pre_order_dispatch_days"],
          message: "Estimated dispatch days (>= 1) is required for Pre-Order products.",
        });
      }
    }
  });

// ─── Custom Order Request & Quotation Schemas ─────────────────────────────────

export const customOrderRequestSchema = z.object({
  customer_name: z.string().trim().min(2, "Full name is required").max(120),
  customer_email: z.string().trim().email("Valid email address is required").max(254),
  customer_phone: z.string().trim().min(7, "Valid phone number is required").max(25),
  product_id: z.string().uuid("Invalid product reference"),
  quantity: z.number().int().min(1, "Quantity must be at least 1").max(10000),
  customization_description: z
    .string()
    .trim()
    .min(10, "Please describe your customization requirements (at least 10 characters)")
    .max(4000),
  preferred_size: z.string().trim().max(80).nullable().optional(),
  preferred_color: z.string().trim().max(80).nullable().optional(),
  preferred_design: z.string().trim().max(250).nullable().optional(),
  preferred_material: z.string().trim().max(120).nullable().optional(),
  other_specifications: z.string().trim().max(2000).nullable().optional(),
  reference_images: z.array(z.string().trim().min(1).max(500)).max(5).default([]),
  destination_country: z.string().trim().min(2).max(4).default("IN"),
});

export const customOrderQuotationSchema = z.object({
  request_id: z.string().uuid(),
  quotation_amount: z.number().positive("Quotation amount must be greater than zero"),
  quotation_valid_until: z.string().datetime("Valid ISO expiration date is required"),
  estimated_production_days: z.number().int().min(1).max(365),
  quotation_notes: z.string().trim().max(2000).nullable().optional(),
  admin_notes: z.string().trim().max(2000).nullable().optional(),
});

// ─── Inventory & Shipping Eligibility Rules ───────────────────────────────────

/**
 * Only Buy Now items deduct ready-to-ship stock at order creation.
 * Pre-Order and Custom Order items are manufactured after order placement.
 */
export function shouldDeductReadyStock(orderType: ProductOrderType): boolean {
  return orderType === "buy_now";
}

export interface ShippingEligibilityResult {
  eligible: boolean;
  isInternational: boolean;
  blockedReason?: string;
  incompatibleItems: Array<{ productId: string; productName: string }>;
}

/**
 * Server- and client-usable per-item international shipping validator.
 * Never silently removes items; identifies every incompatible item explicitly.
 */
export function validateCartShippingEligibility(
  items: Array<{
    productId: string;
    productName: string;
    isInternationalShippingAvailable: boolean;
  }>,
  destinationCountry: string
): ShippingEligibilityResult {
  const normalizedCountry = (destinationCountry || "IN").trim().toUpperCase();
  const isInternational = normalizedCountry !== "IN" && normalizedCountry !== "INDIA";

  if (!isInternational) {
    return { eligible: true, isInternational: false, incompatibleItems: [] };
  }

  const incompatibleItems = items
    .filter((item) => !item.isInternationalShippingAvailable)
    .map((item) => ({ productId: item.productId, productName: item.productName }));

  if (incompatibleItems.length > 0) {
    return {
      eligible: false,
      isInternational: true,
      blockedReason:
        "One or more items in your cart are not eligible for international shipping.",
      incompatibleItems,
    };
  }

  if (!ORDER_SYSTEM_POLICY_FLAGS.internationalCheckoutEnabled) {
    return {
      eligible: false,
      isInternational: true,
      blockedReason:
        "International checkout is pending final shipping rate approval. Please contact Kauseyah concierge for international orders.",
      incompatibleItems: [],
    };
  }

  return { eligible: true, isInternational: true, incompatibleItems: [] };
}

// ─── Server-Side Status Transition Maps ───────────────────────────────────────

const BUY_NOW_TRANSITIONS: Record<string, string[]> = {
  new: ["confirmed", "processing", "cancelled"],
  pending: ["confirmed", "processing", "cancelled"],
  confirmed: ["processing", "shipped", "cancelled"],
  processing: ["shipped", "delivered", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
  failed_inventory: ["cancelled", "refunded"],
};

const PRE_ORDER_TRANSITIONS: Record<string, string[]> = {
  new: ["confirmed", "cancelled"],
  pending: ["confirmed", "cancelled"],
  confirmed: ["manufacturing", "cancelled"],
  manufacturing: ["quality_check", "cancelled"],
  quality_check: ["ready_for_dispatch", "manufacturing"],
  ready_for_dispatch: ["shipped"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

const CUSTOM_ORDER_TRANSITIONS: Record<CustomOrderStatus, CustomOrderStatus[]> = {
  request_received: ["under_review", "rejected", "cancelled", "on_hold"],
  under_review: ["quotation_sent", "rejected", "cancelled", "on_hold"],
  quotation_sent: ["customer_approved", "rejected", "cancelled", "on_hold"],
  customer_approved: ["payment_pending", "confirmed", "cancelled", "on_hold"],
  payment_pending: ["confirmed", "cancelled", "on_hold"],
  confirmed: ["in_production", "cancelled", "on_hold"],
  in_production: ["quality_check", "on_hold", "cancelled"],
  quality_check: ["shipped", "in_production", "on_hold"],
  shipped: ["delivered"],
  delivered: [],
  rejected: [],
  cancelled: [],
  on_hold: ["under_review", "quotation_sent", "confirmed", "in_production", "cancelled"],
};

export function isValidOrderStatusTransition(
  orderType: ProductOrderType | "mixed",
  fromStatus: OrderStatus | string,
  toStatus: OrderStatus | string
): boolean {
  if (fromStatus === toStatus) return true;
  const map = orderType === "pre_order" ? PRE_ORDER_TRANSITIONS : BUY_NOW_TRANSITIONS;
  const allowed = map[fromStatus] || [];
  return allowed.includes(toStatus);
}

export function isValidCustomOrderTransition(
  fromStatus: CustomOrderStatus,
  toStatus: CustomOrderStatus
): boolean {
  if (fromStatus === toStatus) return true;
  const allowed = CUSTOM_ORDER_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}
