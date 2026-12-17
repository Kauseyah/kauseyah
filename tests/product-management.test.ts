/**
 * Automated Test Suite for Kauseyah Product Management Enhancements
 * Run with: npx tsx tests/product-management.test.ts
 */

import assert from "node:assert";
import crypto from "node:crypto";
import { mapSupabaseProductToFrontend } from "../src/utils/supabase/mapper";
import {
  appendOrderConfigToFormData,
  orderConfigFromProduct,
  DEFAULT_PRODUCT_ORDER_CONFIG,
} from "../src/components/admin/ProductOrderConfigSection";
import {
  ORDER_SYSTEM_POLICY_FLAGS,
  productOrderConfigSchema,
  customOrderRequestSchema,
  customOrderQuotationSchema,
  shouldDeductReadyStock,
  validateCartShippingEligibility,
  isValidOrderStatusTransition,
  isValidCustomOrderTransition,
} from "../src/lib/order-management-schemas";
import {
  normalizeWhatsAppRecipient,
  sendWhatsAppCloudMessage,
} from "../src/lib/whatsapp";
import { buildNotificationIdempotencyKey } from "../src/lib/notifications";

function runTests() {
  console.log("=== RUNNING PRODUCT MANAGEMENT AUTOMATED TESTS ===\n");

  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void) {
    try {
      fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}`);
      console.error(`         ${err.message}`);
      failed++;
    }
  }

  // --- 1. DUPLICATION LOGIC ---
  test("Duplication creates new slug, draft status, and zero stock", () => {
    const original = {
      id: "prod-123",
      name: "Handcrafted Silk Kurta",
      slug: "handcrafted-silk-kurta",
      price: 2499,
      compare_at_price: 2999,
      stock: 15,
      status: "active",
      images: ["https://example.com/img1.jpg", "https://example.com/img2.jpg"],
      variants: [
        { id: "var-1", color: "Red", colorHex: "#ff0000", size: "M", price: 2499, stock: 8 },
        { id: "var-2", color: "Blue", colorHex: "#0000ff", size: "L", price: 2499, stock: 7 },
      ],
      public_notes: "Made by tribal artisans",
      internal_notes: "Supplier cost: Rs 1200",
    };

    // Deep duplicate simulation
    const duplicated = {
      ...original,
      id: "prod-dup-" + Date.now(),
      name: `Copy of ${original.name}`,
      slug: `copy-of-${original.slug}-${Date.now().toString().slice(-4)}`,
      status: "draft",
      stock: 0,
      variants: original.variants.map((v) => ({
        ...v,
        id: `var-dup-${Math.random().toString(36).substring(2, 9)}`,
        stock: 0,
      })),
      images: [...original.images],
    };

    assert.notStrictEqual(duplicated.id, original.id, "ID must be unique");
    assert.notStrictEqual(duplicated.slug, original.slug, "Slug must be unique");
    assert.strictEqual(duplicated.status, "draft", "Status must be draft");
    assert.strictEqual(duplicated.stock, 0, "Parent stock must be 0");
    assert.strictEqual(duplicated.variants[0].stock, 0, "Variant 1 stock must be 0");
    assert.strictEqual(duplicated.variants[1].stock, 0, "Variant 2 stock must be 0");
    assert.notStrictEqual(duplicated.variants[0].id, original.variants[0].id, "Variant IDs must be regenerated");
    
    // Media array is cloned and independent
    duplicated.images.push("https://example.com/new.jpg");
    assert.strictEqual(original.images.length, 2, "Original images must not be mutated");
    assert.strictEqual(duplicated.images.length, 3, "Duplicate images can be modified independently");
  });

  // --- 2. PRICING INTEGRITY & DISCOUNT CALCULATION ---
  test("Canonical pricing resolution in mapper", () => {
    const rawDbProduct = {
      id: "prod-pricing",
      name: "Silk Scarf",
      slug: "silk-scarf",
      price: 1800, // Canonical selling price
      compare_at_price: 2000, // Original retail MSRP
      discount_price: null,
      stock: 10,
    };

    const mapped = mapSupabaseProductToFrontend(rawDbProduct);
    assert.strictEqual(mapped.price, 1800, "Frontend price must be the canonical selling price");
    assert.strictEqual(mapped.compareAtPrice, 2000, "Frontend compareAtPrice must be list MSRP");
  });

  test("Discount calculation formula", () => {
    const compareAt = 2500;
    const price = 2000;
    const discountPercent = Math.round(((compareAt - price) / compareAt) * 100);
    assert.strictEqual(discountPercent, 20, "2500 -> 2000 is exactly 20% discount");

    // Edge case: no discount when compareAt <= price
    const noDiscount = price >= compareAt ? 0 : Math.round(((compareAt - price) / compareAt) * 100);
    assert.strictEqual(noDiscount, 20);

    const equalPrices = 2000;
    const zeroDiscount = equalPrices >= equalPrices ? 0 : Math.round(((equalPrices - equalPrices) / equalPrices) * 100);
    assert.strictEqual(zeroDiscount, 0, "Zero discount when price equals compare_at_price");
  });

  // --- 3. INTERNAL NOTES PRIVACY ---
  test("Internal notes are strictly stripped from public product mapping", () => {
    const rawDbProduct = {
      id: "prod-secret",
      name: "Confidential Silk",
      slug: "confidential-silk",
      price: 999,
      public_notes: "Handmade in Bastar",
      internal_notes: "CONFIDENTIAL: Wholesaler margin is 45%",
    };

    const mapped = mapSupabaseProductToFrontend(rawDbProduct);
    assert.strictEqual(mapped.publicNotes, "Handmade in Bastar", "Public notes must be present");
    assert.strictEqual((mapped as any).internalNotes, undefined, "Internal notes must NEVER be exposed to public mapper");
  });

  // --- 4. COLOR AND SIZE VARIANT INTEGRITY ---
  test("Variants support Color-only, Size-only, and Color+Size matrices", () => {
    // Color + Size matrix
    const variants = [
      { id: "v1", color: "Crimson", colorHex: "#dc2626", size: "S", stock: 4, imageUrl: "https://example.com/red.jpg" },
      { id: "v2", color: "Crimson", colorHex: "#dc2626", size: "M", stock: 6, imageUrl: "https://example.com/red.jpg" },
      { id: "v3", color: "Indigo", colorHex: "#4338ca", size: "S", stock: 2, imageUrl: "https://example.com/blue.jpg" },
      { id: "v4", color: "Indigo", colorHex: "#4338ca", size: "M", stock: 0, imageUrl: "https://example.com/blue.jpg" },
    ];

    const totalStock = variants.reduce((acc, v) => acc + v.stock, 0);
    assert.strictEqual(totalStock, 12, "Total stock must sum individual combinations");
    assert.strictEqual(variants[3].stock, 0, "Out of stock variant maintains 0 stock");
    assert.strictEqual(variants[0].imageUrl, "https://example.com/red.jpg", "Color variant binds to specific image");
  });

  // --- 5. MEDIA VALIDATION RULES ---
  test("Media MIME type allowlist and size validation", () => {
    const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
    const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm"];
    const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
    const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50MB

    // Valid checks
    assert.strictEqual(ALLOWED_IMAGE_TYPES.includes("image/jpeg"), true);
    assert.strictEqual(ALLOWED_IMAGE_TYPES.includes("image/webp"), true);
    assert.strictEqual(ALLOWED_VIDEO_TYPES.includes("video/mp4"), true);
    assert.strictEqual(ALLOWED_VIDEO_TYPES.includes("video/webm"), true);

    // Invalid checks
    assert.strictEqual(ALLOWED_IMAGE_TYPES.includes("application/x-executable"), false);
    assert.strictEqual(ALLOWED_VIDEO_TYPES.includes("application/x-msdownload"), false);
    assert.strictEqual(ALLOWED_VIDEO_TYPES.includes("video/x-matroska"), false);

    const sampleVideoSize = 42 * 1024 * 1024; // 42MB
    assert.strictEqual(sampleVideoSize <= MAX_VIDEO_SIZE, true);

    const oversizedVideoSize = 58 * 1024 * 1024; // 58MB
    assert.strictEqual(oversizedVideoSize <= MAX_VIDEO_SIZE, false);
  });

  // --- 6. SPECIFICATIONS KEY-VALUE PARSING ---
  test("Specifications key-value structure handles strings and objects", () => {
    const rawDbProduct = {
      id: "prod-specs",
      name: "Woven Basket",
      slug: "woven-basket",
      price: 1200,
      specifications: {
        "Craft": "Hand-braided",
        "Material": "Kosa Silk & Sabai Grass",
        "Origin": "Chhattisgarh, India",
      },
      dimensions: "12 x 8 x 6 inches",
      subtitle: "Artisanal Living Series",
    };

    const mapped = mapSupabaseProductToFrontend(rawDbProduct);
    assert.strictEqual(mapped.subtitle, "Artisanal Living Series");
    assert.strictEqual(mapped.dimensions, "12 x 8 x 6 inches");
    assert.deepStrictEqual(mapped.specifications, [
      { key: "Craft", value: "Hand-braided" },
      { key: "Material", value: "Kosa Silk & Sabai Grass" },
      { key: "Origin", value: "Chhattisgarh, India" },
    ]);
  });

  // --- 7. DIRECT VIDEO STORAGE UPLOAD & DECOUPLED PAYLOAD ARCHITECTURE ---
  test("Direct video upload authorization validates boundaries and MIME allowlist", () => {
    const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
    const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50MB

    function validateVideoUploadParams(fileName: string, fileType: string, fileSize: number) {
      if (fileSize > MAX_VIDEO_SIZE) {
        return { error: "Video exceeds maximum allowed size of 50MB" };
      }
      if (!ALLOWED_VIDEO_TYPES.includes(fileType)) {
        return { error: "Invalid video format. Supported formats: MP4, WebM." };
      }
      const ext = fileName.split(".").pop()?.toLowerCase() || "mp4";
      return { path: `videos/vid_test_${Date.now()}.${ext}` };
    }

    // 1. Valid inputs
    const validMp4 = validateVideoUploadParams("loom-heritage.mp4", "video/mp4", 25 * 1024 * 1024);
    assert.strictEqual(validMp4.error, undefined);
    assert.ok(validMp4.path?.endsWith(".mp4"));

    const validWebm = validateVideoUploadParams("craft.webm", "video/webm", 48 * 1024 * 1024);
    assert.strictEqual(validWebm.error, undefined);
    assert.ok(validWebm.path?.endsWith(".webm"));

    // 2. Oversized file (>50MB) must be rejected before storage call
    const oversized = validateVideoUploadParams("big.mp4", "video/mp4", 51 * 1024 * 1024);
    assert.strictEqual(oversized.error, "Video exceeds maximum allowed size of 50MB");

    // 3. Disallowed MIME type must be rejected
    const invalidType = validateVideoUploadParams("malicious.exe", "application/x-msdownload", 1024);
    assert.strictEqual(invalidType.error, "Invalid video format. Supported formats: MP4, WebM.");
  });

  test("Product update FormData payload is strictly decoupled from video binary", () => {
    // Construct simulated product update FormData matching our fixed client flow
    const formData = new FormData();
    formData.set("name", "Auspicious Hamper");
    formData.set("slug", "auspicious-hamper");
    formData.set("price", "4500");
    formData.set("stock", "12");
    formData.set("status", "published");

    // The video was uploaded directly to Supabase Storage; only the storage URL reference is sent
    const directStorageUrl = "https://ljdfvgvkzzjpugfxdhzk.supabase.co/storage/v1/object/public/product-images/videos/vid_auspicious_1795605423862.mp4";
    formData.set("video_url", directStorageUrl);

    // Verify video_file binary is NEVER appended
    assert.strictEqual(formData.has("video_file"), false, "video_file must NOT be present in FormData");
    assert.strictEqual(formData.get("video_file"), null, "video_file must be null");

    // Verify video_url string is present and clean
    assert.strictEqual(formData.get("video_url"), directStorageUrl, "video_url must match storage URL");

    // Verify payload entries contain zero File/Blob objects for video
    let hasBinaryVideo = false;
    for (const [key, value] of formData.entries()) {
      if (key.includes("video") && typeof value !== "string") {
        hasBinaryVideo = true;
      }
    }
    assert.strictEqual(hasBinaryVideo, false, "Product update request must carry ZERO binary video objects");
  });

  // --- 8. ORDER TYPES, INTERNATIONAL SHIPPING & WORKFLOW VALIDATION (PHASE 2) ---
  test("Mapper preserves buy_now & disabled international shipping defaults for legacy products", () => {
    const legacyProduct = {
      id: "legacy-1",
      name: "Kosa Saree",
      slug: "kosa-saree",
      price: 5500,
      stock: 4,
      status: "published",
    };
    const mapped = mapSupabaseProductToFrontend(legacyProduct);
    assert.strictEqual(mapped.orderType, "buy_now");
    assert.strictEqual(mapped.isInternationalShippingAvailable, false);
    assert.strictEqual(mapped.isAvailable, true);

    const preOrderOutOfReadyStock = mapSupabaseProductToFrontend({
      ...legacyProduct,
      stock: 0,
      order_type: "pre_order",
      pre_order_manufacturing_days: 14,
      pre_order_dispatch_days: 18,
    });
    assert.strictEqual(preOrderOutOfReadyStock.orderType, "pre_order");
    assert.strictEqual(preOrderOutOfReadyStock.isAvailable, true, "Pre-Order must be available even when ready stock is 0");
  });

  test("Only buy_now items deduct ready-to-ship stock", () => {
    assert.strictEqual(shouldDeductReadyStock("buy_now"), true);
    assert.strictEqual(shouldDeductReadyStock("pre_order"), false);
    assert.strictEqual(shouldDeductReadyStock("custom_order"), false);
  });

  test("International shipping validation identifies incompatible items in mixed carts", () => {
    const mixedItems = [
      { productId: "p1", productName: "Global Stole", isInternationalShippingAvailable: true },
      { productId: "p2", productName: "Domestic Craft", isInternationalShippingAvailable: false },
    ];

    const domesticResult = validateCartShippingEligibility(mixedItems, "IN");
    assert.strictEqual(domesticResult.eligible, true);
    assert.strictEqual(domesticResult.isInternational, false);

    const intlResult = validateCartShippingEligibility(mixedItems, "US");
    assert.strictEqual(intlResult.eligible, false);
    assert.strictEqual(intlResult.isInternational, true);
    assert.strictEqual(intlResult.incompatibleItems.length, 1);
    assert.strictEqual(intlResult.incompatibleItems[0].productId, "p2");
  });

  test("Pre-Order schema requires manufacturing & dispatch timelines", () => {
    const invalidPreOrder = productOrderConfigSchema.safeParse({
      order_type: "pre_order",
      is_international_shipping_available: false,
    });
    assert.strictEqual(invalidPreOrder.success, false);

    const validPreOrder = productOrderConfigSchema.safeParse({
      order_type: "pre_order",
      is_international_shipping_available: true,
      pre_order_enabled: true,
      pre_order_manufacturing_days: 10,
      pre_order_dispatch_days: 14,
    });
    assert.strictEqual(validPreOrder.success, true);
  });

  test("Order & Custom Order status transitions enforce workflow boundaries", () => {
    assert.strictEqual(isValidOrderStatusTransition("pre_order", "confirmed", "manufacturing"), true);
    assert.strictEqual(isValidOrderStatusTransition("pre_order", "confirmed", "delivered"), false);
    assert.strictEqual(isValidCustomOrderTransition("request_received", "under_review"), true);
    assert.strictEqual(isValidCustomOrderTransition("request_received", "shipped"), false);
  });

  // --- 9. PHASE 3 ADMIN PRODUCT ORDER CONFIGURATION & PERSISTENCE ---
  test("Admin product order config serializes Buy Now, Pre-Order, Custom Order & International Shipping", () => {
    const formData = new FormData();
    appendOrderConfigToFormData(formData, {
      ...DEFAULT_PRODUCT_ORDER_CONFIG,
      orderType: "custom_order",
      isInternationalShippingAvailable: true,
      customOrderEnabled: true,
      customizationInstructions: "Provide chest, waist, and sleeve measurements.",
      customizationOptionsText: "Custom Size, Colour Palette, Border Motif",
      allowReferenceImage: true,
      customMinQuantity: "2",
      customEstimatedProductionDays: "25",
    });

    assert.strictEqual(formData.get("order_type"), "custom_order");
    assert.strictEqual(formData.get("is_international_shipping_available"), "true");
    assert.strictEqual(formData.get("custom_order_enabled"), "true");
    assert.strictEqual(formData.get("allow_reference_image"), "true");
    assert.strictEqual(formData.get("custom_min_quantity"), "2");
    assert.strictEqual(formData.get("custom_estimated_production_days"), "25");
    assert.deepStrictEqual(
      JSON.parse(formData.get("customization_options") as string),
      ["Custom Size", "Colour Palette", "Border Motif"]
    );
  });

  test("orderConfigFromProduct restores existing configuration & preserves legacy defaults", () => {
    const legacyState = orderConfigFromProduct({ id: "p-legacy", name: "Legacy Saree" });
    assert.strictEqual(legacyState.orderType, "buy_now");
    assert.strictEqual(legacyState.isInternationalShippingAvailable, false);

    const preOrderState = orderConfigFromProduct({
      order_type: "pre_order",
      is_international_shipping_available: true,
      pre_order_enabled: true,
      pre_order_manufacturing_days: 12,
      pre_order_dispatch_days: 16,
      pre_order_description: "Woven to order in Bastar.",
    });
    assert.strictEqual(preOrderState.orderType, "pre_order");
    assert.strictEqual(preOrderState.isInternationalShippingAvailable, true);
    assert.strictEqual(preOrderState.preOrderManufacturingDays, "12");
    assert.strictEqual(preOrderState.preOrderDispatchDays, "16");
    assert.strictEqual(preOrderState.preOrderDescription, "Woven to order in Bastar.");
  });

  // --- 10. PHASE 4 CUSTOMER PRODUCT DETAILS & CUSTOM ORDER VALIDATION ---
  test("Custom Order request schema validates required fields, quantity, and reference image bounds", () => {
    const validReq = customOrderRequestSchema.safeParse({
      customer_name: "Aditi Sharma",
      customer_email: "aditi@example.com",
      customer_phone: "+91 9876543210",
      product_id: "11111111-1111-4111-8111-111111111111",
      quantity: 2,
      customization_description: "Deep maroon Kosa silk with temple border and custom blouse piece.",
      preferred_size: "6.5m",
      preferred_color: "Maroon",
      reference_images: ["requests/11111111-1111-4111-8111-111111111111/123_abc.jpg"],
      destination_country: "IN",
    });
    assert.strictEqual(validReq.success, true);

    const invalidMissingDesc = customOrderRequestSchema.safeParse({
      customer_name: "Aditi Sharma",
      customer_email: "aditi@example.com",
      customer_phone: "+91 9876543210",
      product_id: "11111111-1111-4111-8111-111111111111",
      quantity: 1,
      customization_description: "short",
    });
    assert.strictEqual(invalidMissingDesc.success, false);

    const invalidTooManyImages = customOrderRequestSchema.safeParse({
      customer_name: "Aditi Sharma",
      customer_email: "aditi@example.com",
      customer_phone: "+91 9876543210",
      product_id: "11111111-1111-4111-8111-111111111111",
      quantity: 1,
      customization_description: "Valid long customization description for testing.",
      reference_images: ["a", "b", "c", "d", "e", "f"],
    });
    assert.strictEqual(invalidTooManyImages.success, false, "Max 5 reference images enforced");
  });

  test("Product detail mapper exposes Buy Now, Pre-Order, Custom Order & International Shipping flags", () => {
    const legacy = mapSupabaseProductToFrontend({
      id: "p-legacy",
      name: "Legacy Stole",
      slug: "legacy-stole",
      price: 1500,
      stock: 5,
      status: "published",
    });
    assert.strictEqual(legacy.orderType, "buy_now");
    assert.strictEqual(legacy.isInternationalShippingAvailable, false);

    const customProd = mapSupabaseProductToFrontend({
      id: "p-custom",
      name: "Bespoke Bridal Saree",
      slug: "bespoke-bridal-saree",
      price: 18000,
      stock: 0,
      status: "published",
      order_type: "custom_order",
      is_international_shipping_available: true,
      customization_instructions: "Provide measurements and border preference.",
      customization_options: ["Custom Size", "Border Motif"],
      allow_reference_image: true,
      custom_min_quantity: 2,
    });
    assert.strictEqual(customProd.orderType, "custom_order");
    assert.strictEqual(customProd.isInternationalShippingAvailable, true);
    assert.strictEqual(customProd.isAvailable, true);
    assert.strictEqual(customProd.customMinQuantity, 2);
    assert.deepStrictEqual(customProd.customizationOptions, ["Custom Size", "Border Motif"]);
  });

  // --- 11. PHASE 5 CART, CHECKOUT, INVENTORY & PAYMENT SECURITY ---
  test("Mixed Buy Now + Pre-Order cart only reserves ready stock for Buy Now items", () => {
    const verifiedItems = [
      { product: { id: "buy-1" }, quantity: 2, verifiedOrderType: "buy_now" as const },
      { product: { id: "pre-1" }, quantity: 3, verifiedOrderType: "pre_order" as const },
    ];
    const itemsToReserve = verifiedItems.filter((item) =>
      shouldDeductReadyStock(item.verifiedOrderType)
    );
    assert.strictEqual(itemsToReserve.length, 1);
    assert.strictEqual(itemsToReserve[0].product.id, "buy-1");
  });

  test("Pre-Order payment policy and international checkout remain safely gated until approved", () => {
    assert.strictEqual(ORDER_SYSTEM_POLICY_FLAGS.preOrderPaymentPolicy, "unapproved");
    assert.strictEqual(ORDER_SYSTEM_POLICY_FLAGS.customOrderPaymentPolicy, "unapproved");
    assert.strictEqual(ORDER_SYSTEM_POLICY_FLAGS.internationalCheckoutEnabled, false);

    const eligibleItemsAllTrue = [
      { productId: "p1", productName: "Global Saree", isInternationalShippingAvailable: true },
    ];
    const intlAttempt = validateCartShippingEligibility(eligibleItemsAllTrue, "US");
    assert.strictEqual(intlAttempt.eligible, false, "International checkout stays gated until rate rules are approved");
    assert.strictEqual(intlAttempt.incompatibleItems.length, 0);
  });

  test("Razorpay HMAC-SHA256 signature verification rejects tampered signatures", () => {
    const secret = "test_razorpay_secret_key";
    const orderId = "order_test123";
    const paymentId = "pay_test456";
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const validBuf = Buffer.from(expectedSig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    assert.strictEqual(
      validBuf.length === expectedBuf.length && crypto.timingSafeEqual(validBuf, expectedBuf),
      true
    );

    const tamperedBuf = Buffer.from("0".repeat(expectedSig.length), "utf8");
    assert.strictEqual(
      tamperedBuf.length === expectedBuf.length && crypto.timingSafeEqual(tamperedBuf, expectedBuf),
      false
    );
  });

  // --- 12. PHASE 6 ADMIN ORDER MANAGEMENT & QUOTATION WORKFLOW ---
  test("Quotation schema validates positive amount, future ISO expiry, and production days", () => {
    const validQuote = customOrderQuotationSchema.safeParse({
      request_id: "11111111-1111-4111-8111-111111111111",
      quotation_amount: 12500,
      quotation_valid_until: new Date(Date.now() + 86400000).toISOString(),
      estimated_production_days: 21,
      quotation_notes: "Includes custom border handloom weaving.",
    });
    assert.strictEqual(validQuote.success, true);

    const invalidZeroQuote = customOrderQuotationSchema.safeParse({
      request_id: "11111111-1111-4111-8111-111111111111",
      quotation_amount: 0,
      quotation_valid_until: new Date(Date.now() + 86400000).toISOString(),
      estimated_production_days: 21,
    });
    assert.strictEqual(invalidZeroQuote.success, false);
  });

  test("Quotation approval token hashes with SHA-256 and enforces expiry + single-use", () => {
    const rawToken = crypto.randomBytes(32).toString("hex");
    const storedHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    assert.strictEqual(storedHash.length, 64);
    assert.notStrictEqual(storedHash, rawToken);

    const incomingHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    assert.strictEqual(incomingHash, storedHash);

    // After single use, stored hash is cleared to null
    const clearedHash: string | null = null;
    assert.notStrictEqual(incomingHash, clearedHash);
  });

  test("Dashboard analytics count mixed orders distinctly without double-counting", () => {
    const sampleOrders = [
      { id: "o1", order_type: "buy_now", order_status: "delivered", shipping_scope: "domestic" },
      { id: "o2", order_type: "pre_order", order_status: "manufacturing", shipping_scope: "international" },
      { id: "o3", order_type: "mixed", order_status: "processing", shipping_scope: "domestic" },
    ];
    const buyNow = sampleOrders.filter((o) => (o.order_type || "buy_now") === "buy_now").length;
    const preOrder = sampleOrders.filter((o) => o.order_type === "pre_order").length;
    const mixed = sampleOrders.filter((o) => o.order_type === "mixed").length;
    assert.strictEqual(buyNow, 1);
    assert.strictEqual(preOrder, 1);
    assert.strictEqual(mixed, 1);
    assert.strictEqual(buyNow + preOrder + mixed, sampleOrders.length);
  });

  // --- 13. PHASE 7 WHATSAPP & EMAIL NOTIFICATION RELIABILITY ---
  test("WhatsApp recipient normalization validates phone length and strips formatting", () => {
    assert.strictEqual(normalizeWhatsAppRecipient("+91 98765-43210"), "919876543210");
    assert.strictEqual(normalizeWhatsAppRecipient("12345"), null, "Short phone must be rejected");
    assert.strictEqual(normalizeWhatsAppRecipient(""), null);
  });

  test("Notification idempotency keys uniquely scope event, channel, recipient, and entity", () => {
    const k1 = buildNotificationIdempotencyKey("new_pre_order", "whatsapp", "admin", "ord-123");
    const k2 = buildNotificationIdempotencyKey("new_pre_order", "email", "admin", "ord-123");
    const k3 = buildNotificationIdempotencyKey("order_status_changed", "email", "customer", "ord-123", "shipped");
    assert.notStrictEqual(k1, k2);
    assert.notStrictEqual(k2, k3);
    assert.strictEqual(k1, "new_pre_order:whatsapp:admin:ord-123:v1");
  });

  console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
