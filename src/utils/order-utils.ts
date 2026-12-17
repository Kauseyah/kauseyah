import { createClient } from "@supabase/supabase-js";
import {
  calculateShipping,
  calculateGiftCharge,
  DEFAULT_GIFT_CHARGE,
} from "@/constants";
import type { ProductOrderType, OrderShippingScope, PaymentPolicy } from "@/types";
import {
  ORDER_SYSTEM_POLICY_FLAGS,
  shouldDeductReadyStock,
  validateCartShippingEligibility,
} from "@/lib/order-management-schemas";

export interface SecureOrderTotalsOptions {
  destinationCountry?: string;
}

function isMissingPhase2ColumnError(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("order_type") ||
    lower.includes("is_international_shipping_available") ||
    lower.includes("pre_order_") ||
    lower.includes("schema cache")
  );
}

export async function calculateSecureOrderTotals(
  cartItems: any[],
  options: SecureOrderTotalsOptions = {}
) {
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const productIds = cartItems.map((item: any) => item.product.id);

  let dbProducts: any[] | null = null;
  let dbProductsError: any = null;

  const fullQuery = await supabaseAdmin
    .from("products")
    .select(
      "id, name, price, stock, variants, status, order_type, is_international_shipping_available, pre_order_enabled, pre_order_manufacturing_days, pre_order_dispatch_days"
    )
    .in("id", productIds);

  if (fullQuery.error && isMissingPhase2ColumnError(fullQuery.error.message)) {
    // Graceful fallback when Phase 2 migration has not yet been applied
    const legacyQuery = await supabaseAdmin
      .from("products")
      .select("id, name, price, stock, variants, status")
      .in("id", productIds);
    dbProducts = legacyQuery.data;
    dbProductsError = legacyQuery.error;
  } else {
    dbProducts = fullQuery.data;
    dbProductsError = fullQuery.error;
  }

  if (dbProductsError || !dbProducts) {
    throw new Error("Failed to verify products.");
  }

  let calculatedSubtotal = 0;
  const verifiedCartItems: any[] = [];
  const shippingCheckItems: Array<{
    productId: string;
    productName: string;
    isInternationalShippingAvailable: boolean;
  }> = [];

  for (const item of cartItems) {
    const dbProduct = dbProducts.find((p: any) => p.id === item.product.id);
    if (!dbProduct) {
      throw new Error(`Product ${item.product.name} not found.`);
    }

    const rawOrderType = dbProduct.order_type;
    const verifiedOrderType: ProductOrderType =
      rawOrderType === "pre_order" || rawOrderType === "custom_order"
        ? rawOrderType
        : "buy_now";

    if (verifiedOrderType === "custom_order") {
      throw new Error(
        `"${dbProduct.name}" is a Custom Order product and must be submitted via Request Customization & quotation approval.`
      );
    }

    if (dbProduct.status && dbProduct.status !== "published") {
      throw new Error(`"${dbProduct.name}" is currently unavailable for purchase.`);
    }

    if (verifiedOrderType === "pre_order" && dbProduct.pre_order_enabled === false) {
      throw new Error(`Pre-orders for "${dbProduct.name}" are currently paused.`);
    }

    const verifiedIntlShipping = Boolean(dbProduct.is_international_shipping_available);
    shippingCheckItems.push({
      productId: dbProduct.id,
      productName: dbProduct.name,
      isInternationalShippingAvailable: verifiedIntlShipping,
    });

    let itemPrice = dbProduct.price;
    let verifiedVariant: any = {};
    let availableStock = dbProduct.stock ?? 0;

    // Check if the specific variant exists in the database
    if (dbProduct.variants && Array.isArray(dbProduct.variants) && dbProduct.variants.length > 0) {
      const dbVariant = dbProduct.variants.find((v: any) => {
        const matchColor = item.variant?.color ? v.color === item.variant.color : true;
        const matchSize = item.variant?.size ? v.size === item.variant.size : true;
        return matchColor && matchSize;
      });

      if (dbVariant) {
        if (dbVariant.price !== undefined) {
          itemPrice = dbVariant.price;
        }
        if (typeof dbVariant.stock === "number") {
          availableStock = dbVariant.stock;
        }
        verifiedVariant = {
          color: dbVariant.color,
          colorHex: dbVariant.colorHex,
          size: dbVariant.size,
        };
      } else if (item.variant?.color || item.variant?.size) {
        throw new Error(
          `Invalid variant selected for product ${dbProduct.name}. Please remove it from your cart and try again.`
        );
      }
    } else if (item.variant?.color || item.variant?.size) {
      throw new Error(`Variants are not available for product ${dbProduct.name}.`);
    }

    // Only Buy Now items validate and deduct ready-to-ship stock
    if (shouldDeductReadyStock(verifiedOrderType)) {
      if (typeof availableStock === "number" && availableStock < item.quantity) {
        const variantDesc = [item.variant?.size, item.variant?.color].filter(Boolean).join(" / ");
        throw new Error(
          `Insufficient stock for "${dbProduct.name}${variantDesc ? ` (${variantDesc})` : ""}". Available: ${availableStock}, Requested: ${item.quantity}.`
        );
      }
    }

    calculatedSubtotal += itemPrice * item.quantity;

    // Securely sanitize and verify gift details
    const isGift = Boolean(item.giftDetails?.isGift);
    const packaging = isGift ? Boolean(item.giftDetails?.packaging) : false;
    const message =
      isGift && typeof item.giftDetails?.message === "string"
        ? item.giftDetails.message.trim().substring(0, 250)
        : undefined;

    const verifiedGiftDetails = isGift
      ? {
          isGift: true,
          packaging,
          message,
          charge: packaging ? DEFAULT_GIFT_CHARGE : 0,
        }
      : undefined;

    verifiedCartItems.push({
      ...item,
      variant: verifiedVariant,
      verifiedPrice: itemPrice,
      verifiedOrderType,
      verifiedIsInternationalShippingAvailable: verifiedIntlShipping,
      manufacturingDaysSnapshot:
        verifiedOrderType === "pre_order" &&
        typeof dbProduct.pre_order_manufacturing_days === "number"
          ? dbProduct.pre_order_manufacturing_days
          : null,
      dispatchDaysSnapshot:
        verifiedOrderType === "pre_order" &&
        typeof dbProduct.pre_order_dispatch_days === "number"
          ? dbProduct.pre_order_dispatch_days
          : null,
      giftDetails: verifiedGiftDetails,
    });
  }

  // Validate per-item International Shipping eligibility server-side
  const destinationCountry = (options.destinationCountry || "IN").trim().toUpperCase();
  const shippingEligibility = validateCartShippingEligibility(
    shippingCheckItems,
    destinationCountry
  );
  if (!shippingEligibility.eligible) {
    const names = shippingEligibility.incompatibleItems.map((i) => i.productName).join(", ");
    throw new Error(
      names
        ? `${shippingEligibility.blockedReason} Incompatible items: ${names}`
        : shippingEligibility.blockedReason || "Shipping destination is not eligible."
    );
  }

  // Derive parent order type
  const hasBuyNow = verifiedCartItems.some((i) => i.verifiedOrderType === "buy_now");
  const hasPreOrder = verifiedCartItems.some((i) => i.verifiedOrderType === "pre_order");
  const orderType: "buy_now" | "pre_order" | "mixed" =
    hasBuyNow && hasPreOrder ? "mixed" : hasPreOrder ? "pre_order" : "buy_now";

  // Enforce Pre-Order payment policy gate until explicitly approved
  if (hasPreOrder && ORDER_SYSTEM_POLICY_FLAGS.preOrderPaymentPolicy === "unapproved") {
    throw new Error(
      "Pre-Order checkout payment policy is pending final client approval. Please remove Pre-Order items or await policy activation."
    );
  }

  const shippingScope: OrderShippingScope = shippingEligibility.isInternational
    ? "international"
    : "domestic";
  const paymentPolicy: PaymentPolicy =
    hasPreOrder && ORDER_SYSTEM_POLICY_FLAGS.preOrderPaymentPolicy !== "unapproved"
      ? ORDER_SYSTEM_POLICY_FLAGS.preOrderPaymentPolicy
      : "full_upfront";

  // Gift packaging charges are NOT included in shipping threshold subtotal
  const calculatedShipping = calculateShipping(calculatedSubtotal, verifiedCartItems.length);
  const calculatedGiftCharge = calculateGiftCharge(verifiedCartItems, DEFAULT_GIFT_CHARGE);
  const calculatedTotal = calculatedSubtotal + calculatedShipping + calculatedGiftCharge;

  return {
    calculatedSubtotal,
    calculatedShipping,
    calculatedGiftCharge,
    calculatedTotal,
    verifiedCartItems,
    orderType,
    shippingScope,
    destinationCountry,
    paymentPolicy,
  };
}
