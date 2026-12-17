"use server";

import { createClient } from "@/utils/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { productOrderConfigSchema } from "@/lib/order-management-schemas";

// Helper to ensure user is admin and return the admin client
async function getAdminClient() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) throw new Error("Unauthorized");

  const { data: roleData } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .single();
    
  if (roleData?.role !== 'admin') {
    throw new Error("Unauthorized. Admin privileges required.");
  }
  
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

/**
 * Uploads new product image files and orders the final gallery array so that
 * any newly uploaded image designated via `cover_new_index` becomes index 0 (cover).
 */
async function uploadAndOrderProductImages(
  adminClient: Awaited<ReturnType<typeof getAdminClient>>,
  existingImages: string[],
  imageFiles: File[],
  coverNewIndexRaw: FormDataEntryValue | null
): Promise<string[]> {
  const cleanExisting = existingImages.filter(Boolean);
  const uploadedByIndex: (string | null)[] = [];

  for (const imageFile of imageFiles) {
    if (imageFile && imageFile.size > 0) {
      if (imageFile.size > 10 * 1024 * 1024) {
        throw new Error(`Image ${imageFile.name} exceeds maximum allowed size of 10MB`);
      }
      const fileExt = imageFile.name.split(".").pop()?.toLowerCase() || "jpg";
      const fileName = `img_${Math.random().toString(36).substring(2, 12)}_${Date.now()}.${fileExt}`;

      const { error: uploadError } = await adminClient.storage
        .from("product-images")
        .upload(fileName, imageFile, {
          contentType: imageFile.type || "image/jpeg",
          upsert: false,
        });

      if (uploadError) {
        throw new Error(`Failed to upload image: ${uploadError.message}`);
      }

      const { data: publicUrlData } = adminClient.storage
        .from("product-images")
        .getPublicUrl(fileName);

      uploadedByIndex.push(publicUrlData.publicUrl);
    } else {
      uploadedByIndex.push(null);
    }
  }

  const coverNewIdx =
    typeof coverNewIndexRaw === "string" && coverNewIndexRaw.trim() !== ""
      ? parseInt(coverNewIndexRaw, 10)
      : NaN;

  const coverNewUrl =
    Number.isInteger(coverNewIdx) && coverNewIdx >= 0 && coverNewIdx < uploadedByIndex.length
      ? uploadedByIndex[coverNewIdx]
      : null;

  const remainingNewUrls = uploadedByIndex.filter(
    (url, idx): url is string => Boolean(url) && !(coverNewUrl && idx === coverNewIdx)
  );

  return coverNewUrl
    ? [coverNewUrl, ...cleanExisting, ...remainingNewUrls]
    : [...cleanExisting, ...remainingNewUrls];
}

function parseOptionalPositiveInt(raw: FormDataEntryValue | null): number | null {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const num = parseInt(raw, 10);
  return Number.isNaN(num) ? null : num;
}

/**
 * Parses and validates product order type, pre-order, custom-order, and
 * international shipping fields from FormData using productOrderConfigSchema.
 */
function parseAndValidateOrderConfig(formData: FormData) {
  const rawOrderType = ((formData.get("order_type") as string) || "buy_now").trim();
  const rawOptions = (formData.get("customization_options") as string) || "[]";
  let parsedOptions: string[] = [];
  try {
    const json = JSON.parse(rawOptions);
    if (Array.isArray(json)) {
      parsedOptions = json.map((v) => String(v).trim()).filter(Boolean);
    }
  } catch {
    parsedOptions = rawOptions
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
  }

  const candidate = {
    order_type: rawOrderType,
    is_international_shipping_available:
      formData.get("is_international_shipping_available") === "true",
    pre_order_enabled:
      rawOrderType === "pre_order" ? formData.get("pre_order_enabled") !== "false" : false,
    pre_order_manufacturing_days: parseOptionalPositiveInt(
      formData.get("pre_order_manufacturing_days")
    ),
    pre_order_dispatch_days: parseOptionalPositiveInt(
      formData.get("pre_order_dispatch_days")
    ),
    pre_order_description:
      (formData.get("pre_order_description") as string)?.trim() || null,
    custom_order_enabled:
      rawOrderType === "custom_order" ? formData.get("custom_order_enabled") !== "false" : false,
    customization_instructions:
      (formData.get("customization_instructions") as string)?.trim() || null,
    customization_options: parsedOptions,
    allow_reference_image: formData.get("allow_reference_image") !== "false",
    custom_min_quantity:
      parseOptionalPositiveInt(formData.get("custom_min_quantity")) ?? 1,
    custom_estimated_production_days: parseOptionalPositiveInt(
      formData.get("custom_estimated_production_days")
    ),
  };

  const parsed = productOrderConfigSchema.safeParse(candidate);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new Error(firstIssue?.message || "Invalid product order configuration.");
  }

  return parsed.data;
}

function isMissingPhase2OrderColumnError(dbErrorMessage: string): boolean {
  const lower = dbErrorMessage.toLowerCase();
  return (
    lower.includes("order_type") ||
    lower.includes("is_international_shipping_available") ||
    lower.includes("pre_order_") ||
    lower.includes("custom_order_") ||
    lower.includes("customization_") ||
    lower.includes("allow_reference_image") ||
    lower.includes("custom_min_quantity") ||
    lower.includes("custom_estimated_production_days")
  );
}

function formatSchemaDependencyError(dbErrorMessage: string): string {
  if (isMissingPhase2OrderColumnError(dbErrorMessage)) {
    return `Database schema is missing Phase 2 order-type columns (${dbErrorMessage}). Apply supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql after approval before saving order-type fields.`;
  }
  return `Database error: ${dbErrorMessage}`;
}

const productSchema = z.object({
  name: z.string().min(1, "Name is required"),
  slug: z.string().min(1, "Slug is required"),
  subtitle: z.string().optional().nullable(),
  description: z.string().optional(),
  short_description: z.string().optional().nullable(),
  material: z.string().optional().nullable(),
  care_instructions: z.string().optional().nullable(),
  dimensions: z.string().optional().nullable(),
  specifications: z.any().optional(),
  video_url: z.string().optional().nullable(),
  video_poster_url: z.string().optional().nullable(),
  public_notes: z.string().optional().nullable(),
  internal_notes: z.string().optional().nullable(),
  seo_title: z.string().optional().nullable(),
  seo_description: z.string().optional().nullable(),
  price: z.number().min(0, "Price must be non-negative"),
  compare_at_price: z.number().nullable().optional(),
  discount_price: z.number().nullable().optional(),
  stock: z.number().int().min(0, "Stock cannot be negative"),
  sku: z.string().optional().nullable(),
  category_id: z.string().uuid("Invalid category").optional().nullable(),
  subcategory: z.string().optional().nullable(),
  status: z.enum(["draft", "published", "archived"]),
  featured: z.boolean().default(false),
});

export async function createProduct(formData: FormData) {
  try {
    const adminClient = await getAdminClient();

    // Canonical price resolution:
    // price = selling price
    // compare_at_price = original list price (MSRP)
    const rawPrice = parseFloat(formData.get("price") as string);
    const rawCompareAt = formData.get("compare_at_price") ? parseFloat(formData.get("compare_at_price") as string) : null;
    const rawDiscount = formData.get("discount_price") ? parseFloat(formData.get("discount_price") as string) : null;

    // Validate that compare_at_price > price when provided
    const validatedCompareAt = rawCompareAt && rawCompareAt > rawPrice ? rawCompareAt : (rawDiscount && rawDiscount > rawPrice ? rawDiscount : null);

    const data = {
      name: (formData.get("name") as string)?.trim(),
      slug: (formData.get("slug") as string)?.trim().toLowerCase(),
      subtitle: (formData.get("subtitle") as string)?.trim() || null,
      description: (formData.get("description") as string) || "",
      short_description: (formData.get("short_description") as string)?.trim() || null,
      material: (formData.get("material") as string)?.trim() || null,
      care_instructions: (formData.get("care_instructions") as string)?.trim() || null,
      dimensions: (formData.get("dimensions") as string)?.trim() || null,
      specifications: formData.get("specifications") ? JSON.parse(formData.get("specifications") as string) : [],
      video_url: (formData.get("video_url") as string)?.trim() || null,
      video_poster_url: (formData.get("video_poster_url") as string)?.trim() || null,
      public_notes: (formData.get("public_notes") as string)?.trim() || null,
      internal_notes: (formData.get("internal_notes") as string)?.trim() || null,
      seo_title: (formData.get("seo_title") as string)?.trim() || null,
      seo_description: (formData.get("seo_description") as string)?.trim() || null,
      price: rawPrice,
      compare_at_price: validatedCompareAt,
      discount_price: validatedCompareAt, // Keep legacy field synchronized
      stock: parseInt(formData.get("stock") as string, 10) || 0,
      sku: (formData.get("sku") as string)?.trim() || null,
      category_id: formData.get("category_id") || null,
      subcategory: (formData.get("subcategory") as string)?.trim() || null,
      status: formData.get("status") || "draft",
      featured: formData.get("featured") === "true",
    };

    const validatedData = productSchema.parse(data);
    const validatedOrderConfig = parseAndValidateOrderConfig(formData);

    // Parse variants if provided
    const rawVariants = formData.get("variants") as string;
    let variants: any[] | null = null;
    if (rawVariants) {
      try {
        const parsed = JSON.parse(rawVariants);
        if (Array.isArray(parsed)) {
          variants = parsed.map((v: any, idx: number) => ({
            id: v.id || `var-${Date.now()}-${idx}`,
            size: v.size?.trim() || undefined,
            color: v.color?.trim() || undefined,
            colorHex: v.colorHex || undefined,
            imageUrl: v.imageUrl?.trim() || undefined,
            stock: Math.max(0, parseInt(v.stock, 10) || 0),
            price: typeof v.price === "number" && v.price > 0 ? v.price : undefined,
          }));
        }
      } catch (e) {}
    }

    // If variants with individual stock exist, synchronize parent stock
    if (variants && variants.length > 0 && variants.some((v: any) => typeof v.stock === "number")) {
      const sumVariantStock = variants.reduce(
        (sum: number, v: any) => sum + (typeof v.stock === "number" ? v.stock : 0),
        0
      );
      validatedData.stock = Math.max(0, sumVariantStock);
    }

    // Handle Image Upload & Preservation (supports reordered existing images + new uploads)
    const rawExisting = formData.getAll("existing_images") as string[];
    const existingImages: string[] = [];
    for (const item of rawExisting) {
      if (typeof item === "string" && item.startsWith("[")) {
        try {
          const parsed = JSON.parse(item);
          if (Array.isArray(parsed)) existingImages.push(...parsed);
        } catch (_) {
          existingImages.push(item);
        }
      } else if (item) {
        existingImages.push(item);
      }
    }
    const imageFiles = formData.getAll("images") as File[];
    const imageUrls = await uploadAndOrderProductImages(
      adminClient,
      existingImages,
      imageFiles,
      formData.get("cover_new_index")
    );

    // Handle Video Upload (subject to 50MB limit and MP4/WebM MIME allowlist)
    const videoFile = formData.get("video_file") as File | null;
    if (videoFile && videoFile.size > 0) {
      if (videoFile.size > 50 * 1024 * 1024) {
        throw new Error("Video file exceeds the maximum allowed limit of 50MB");
      }
      const allowedVideoTypes = ["video/mp4", "video/webm", "video/quicktime"];
      if (!allowedVideoTypes.includes(videoFile.type)) {
        throw new Error("Invalid video format. Supported formats: MP4, WebM.");
      }

      const vidExt = videoFile.name.split('.').pop()?.toLowerCase() || "mp4";
      const vidFileName = `vid_${Math.random().toString(36).substring(2, 12)}_${Date.now()}.${vidExt}`;

      const { error: vidUploadErr } = await adminClient.storage
        .from("product-images")
        .upload(vidFileName, videoFile, {
          contentType: videoFile.type,
          upsert: false,
        });

      if (vidUploadErr) {
        throw new Error(`Failed to upload product video: ${vidUploadErr.message}`);
      }

      const { data: vidUrlData } = adminClient.storage
        .from("product-images")
        .getPublicUrl(vidFileName);

      validatedData.video_url = vidUrlData.publicUrl;
    }

    // Handle Video Poster Image Upload
    const posterFile = formData.get("video_poster_file") as File | null;
    if (posterFile && posterFile.size > 0) {
      const posterExt = posterFile.name.split('.').pop()?.toLowerCase() || "jpg";
      const posterFileName = `poster_${Math.random().toString(36).substring(2, 12)}_${Date.now()}.${posterExt}`;

      const { error: posterErr } = await adminClient.storage
        .from("product-images")
        .upload(posterFileName, posterFile, {
          contentType: posterFile.type || "image/jpeg",
          upsert: false,
        });

      if (!posterErr) {
        const { data: posterUrlData } = adminClient.storage
          .from("product-images")
          .getPublicUrl(posterFileName);
        validatedData.video_poster_url = posterUrlData.publicUrl;
      }
    }

    // Automatically register custom subcategory in the global database
    if (validatedData.subcategory && validatedData.category_id) {
      const { data: existingSub } = await adminClient
        .from("subcategories")
        .select("id")
        .eq("category_id", validatedData.category_id)
        .ilike("name", validatedData.subcategory)
        .maybeSingle();
        
      if (!existingSub) {
        const newSlug = validatedData.subcategory.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        await adminClient.from("subcategories").insert({
          name: validatedData.subcategory,
          slug: newSlug,
          category_id: validatedData.category_id
        });
      }
    }

    // Insert Product Record
    const legacyInsert: any = {
      ...validatedData,
      images: imageUrls.length > 0 ? imageUrls : [],
    };

    if (variants && variants.length > 0) {
      legacyInsert.variants = variants;
    }

    const productInsert: any = {
      ...legacyInsert,
      ...validatedOrderConfig,
    };

    let { data: createdProduct, error: insertError } = await adminClient
      .from("products")
      .insert([productInsert])
      .select("id, slug")
      .single();

    if (
      insertError &&
      isMissingPhase2OrderColumnError(insertError.message) &&
      validatedOrderConfig.order_type === "buy_now" &&
      !validatedOrderConfig.is_international_shipping_available
    ) {
      const retry = await adminClient
        .from("products")
        .insert([legacyInsert])
        .select("id, slug")
        .single();
      createdProduct = retry.data;
      insertError = retry.error;
    }

    if (insertError) {
      throw new Error(formatSchemaDependencyError(insertError.message));
    }

    revalidatePath("/admin/products");
    revalidatePath("/collections");
    revalidatePath("/products");
    return { success: true, product: createdProduct };
  } catch (error: any) {
    return { error: error.message || "Failed to create product" };
  }
}

export async function updateProduct(id: string, formData: FormData) {
  try {
    const adminClient = await getAdminClient();

    const rawPrice = parseFloat(formData.get("price") as string);
    const rawCompareAt = formData.get("compare_at_price") ? parseFloat(formData.get("compare_at_price") as string) : null;
    const rawDiscount = formData.get("discount_price") ? parseFloat(formData.get("discount_price") as string) : null;

    // Validate that compare_at_price > price when provided
    const validatedCompareAt = rawCompareAt && rawCompareAt > rawPrice ? rawCompareAt : (rawDiscount && rawDiscount > rawPrice ? rawDiscount : null);

    const data = {
      name: (formData.get("name") as string)?.trim(),
      slug: (formData.get("slug") as string)?.trim().toLowerCase(),
      subtitle: (formData.get("subtitle") as string)?.trim() || null,
      description: (formData.get("description") as string) || "",
      short_description: (formData.get("short_description") as string)?.trim() || null,
      material: (formData.get("material") as string)?.trim() || null,
      care_instructions: (formData.get("care_instructions") as string)?.trim() || null,
      dimensions: (formData.get("dimensions") as string)?.trim() || null,
      specifications: formData.get("specifications") ? JSON.parse(formData.get("specifications") as string) : [],
      video_url: (formData.get("video_url") as string)?.trim() || null,
      video_poster_url: (formData.get("video_poster_url") as string)?.trim() || null,
      public_notes: (formData.get("public_notes") as string)?.trim() || null,
      internal_notes: (formData.get("internal_notes") as string)?.trim() || null,
      seo_title: (formData.get("seo_title") as string)?.trim() || null,
      seo_description: (formData.get("seo_description") as string)?.trim() || null,
      price: rawPrice,
      compare_at_price: validatedCompareAt,
      discount_price: validatedCompareAt,
      stock: parseInt(formData.get("stock") as string, 10) || 0,
      sku: (formData.get("sku") as string)?.trim() || null,
      category_id: formData.get("category_id") || null,
      subcategory: (formData.get("subcategory") as string)?.trim() || null,
      status: formData.get("status") || "draft",
      featured: formData.get("featured") === "true",
    };

    // Video removal flag check
    if (formData.get("remove_video") === "true") {
      data.video_url = null;
      data.video_poster_url = null;
    }

    const validatedData = productSchema.parse(data);
    const validatedOrderConfig = parseAndValidateOrderConfig(formData);

    // Parse variants if provided
    const rawVariants = formData.get("variants") as string;
    let variants: any[] | null = null;
    if (rawVariants) {
      try {
        const parsed = JSON.parse(rawVariants);
        if (Array.isArray(parsed)) {
          variants = parsed.map((v: any, idx: number) => ({
            id: v.id || `var-${Date.now()}-${idx}`,
            size: v.size?.trim() || undefined,
            color: v.color?.trim() || undefined,
            colorHex: v.colorHex || undefined,
            imageUrl: v.imageUrl?.trim() || undefined,
            stock: Math.max(0, parseInt(v.stock, 10) || 0),
            price: typeof v.price === "number" && v.price > 0 ? v.price : undefined,
          }));
        }
      } catch (e) {}
    }

    // If variants with individual stock exist, synchronize parent stock
    if (variants && variants.length > 0 && variants.some((v: any) => typeof v.stock === "number")) {
      const sumVariantStock = variants.reduce(
        (sum: number, v: any) => sum + (typeof v.stock === "number" ? v.stock : 0),
        0
      );
      validatedData.stock = Math.max(0, sumVariantStock);
    }

    // Handle Image Upload & Reordering (preserves ordered array & cover selection)
    const existingImages = formData.getAll("existing_images") as string[];
    const imageFiles = formData.getAll("images") as File[];
    const imageUrls = await uploadAndOrderProductImages(
      adminClient,
      existingImages,
      imageFiles,
      formData.get("cover_new_index")
    );

    // Handle Video Upload (subject to 50MB limit)
    const videoFile = formData.get("video_file") as File | null;
    if (videoFile && videoFile.size > 0) {
      if (videoFile.size > 50 * 1024 * 1024) {
        throw new Error("Video file exceeds the maximum allowed limit of 50MB");
      }
      const allowedVideoTypes = ["video/mp4", "video/webm", "video/quicktime"];
      if (!allowedVideoTypes.includes(videoFile.type)) {
        throw new Error("Invalid video format. Supported formats: MP4, WebM.");
      }

      const vidExt = videoFile.name.split('.').pop()?.toLowerCase() || "mp4";
      const vidFileName = `vid_${Math.random().toString(36).substring(2, 12)}_${Date.now()}.${vidExt}`;

      const { error: vidUploadErr } = await adminClient.storage
        .from("product-images")
        .upload(vidFileName, videoFile, {
          contentType: videoFile.type,
          upsert: false,
        });

      if (vidUploadErr) {
        throw new Error(`Failed to upload product video: ${vidUploadErr.message}`);
      }

      const { data: vidUrlData } = adminClient.storage
        .from("product-images")
        .getPublicUrl(vidFileName);

      validatedData.video_url = vidUrlData.publicUrl;
    }

    // Handle Video Poster Image Upload
    const posterFile = formData.get("video_poster_file") as File | null;
    if (posterFile && posterFile.size > 0) {
      const posterExt = posterFile.name.split('.').pop()?.toLowerCase() || "jpg";
      const posterFileName = `poster_${Math.random().toString(36).substring(2, 12)}_${Date.now()}.${posterExt}`;

      const { error: posterErr } = await adminClient.storage
        .from("product-images")
        .upload(posterFileName, posterFile, {
          contentType: posterFile.type || "image/jpeg",
          upsert: false,
        });

      if (!posterErr) {
        const { data: posterUrlData } = adminClient.storage
          .from("product-images")
          .getPublicUrl(posterFileName);
        validatedData.video_poster_url = posterUrlData.publicUrl;
      }
    }

    // Automatically register custom subcategory in the global database
    if (validatedData.subcategory && validatedData.category_id) {
      const { data: existingSub } = await adminClient
        .from("subcategories")
        .select("id")
        .eq("category_id", validatedData.category_id)
        .ilike("name", validatedData.subcategory)
        .maybeSingle();
        
      if (!existingSub) {
        const newSlug = validatedData.subcategory.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        await adminClient.from("subcategories").insert({
          name: validatedData.subcategory,
          slug: newSlug,
          category_id: validatedData.category_id
        });
      }
    }

    // Prepare Update payload
    const productUpdate: any = {
      ...validatedData,
      ...validatedOrderConfig,
      updated_at: new Date().toISOString(),
    };

    if (imageUrls.length > 0) {
      productUpdate.images = imageUrls;
    } else if (existingImages.length === 0 && imageFiles.some(f => f.size > 0) === false) {
      productUpdate.images = [];
    }
    
    if (variants) {
      productUpdate.variants = variants;
    }

    let { error: updateError } = await adminClient
      .from("products")
      .update(productUpdate)
      .eq("id", id);

    if (
      updateError &&
      isMissingPhase2OrderColumnError(updateError.message) &&
      validatedOrderConfig.order_type === "buy_now" &&
      !validatedOrderConfig.is_international_shipping_available
    ) {
      const legacyUpdate: any = { ...productUpdate };
      for (const key of Object.keys(validatedOrderConfig)) {
        delete legacyUpdate[key];
      }
      const retry = await adminClient
        .from("products")
        .update(legacyUpdate)
        .eq("id", id);
      updateError = retry.error;
    }

    if (updateError) {
      throw new Error(formatSchemaDependencyError(updateError.message));
    }

    revalidatePath("/admin/products");
    revalidatePath(`/admin/products/${id}`);
    revalidatePath("/collections");
    revalidatePath("/products");
    if (validatedData.slug) {
      revalidatePath(`/products/${validatedData.slug}`);
    }
    return { success: true };
  } catch (error: any) {
    return { error: error.message || "Failed to update product" };
  }
}

/**
 * Authorizes a direct video upload to Supabase Storage by creating a signed upload URL.
 * Bypasses the Next.js request body limit by allowing the client to upload
 * the video binary directly to the storage bucket before submitting product data.
 */
export async function createProductVideoUploadUrl(fileName: string, fileType: string, fileSize: number) {
  try {
    const adminClient = await getAdminClient();

    if (fileSize > 50 * 1024 * 1024) {
      return { error: "Video exceeds maximum allowed size of 50MB" };
    }

    const allowed = ["video/mp4", "video/webm", "video/quicktime"];
    if (!allowed.includes(fileType)) {
      return { error: "Invalid video format. Supported formats: MP4, WebM." };
    }

    const ext = fileName.split(".").pop()?.toLowerCase() || "mp4";
    const path = `videos/vid_${Math.random().toString(36).substring(2, 10)}_${Date.now()}.${ext}`;

    const { data, error } = await adminClient.storage
      .from("product-images")
      .createSignedUploadUrl(path);

    if (error || !data) {
      return { error: `Failed to create upload URL: ${error?.message || "Unknown error"}` };
    }

    const { data: publicUrlData } = adminClient.storage
      .from("product-images")
      .getPublicUrl(path);

    return {
      signedUrl: data.signedUrl,
      token: data.token,
      path: data.path,
      publicUrl: publicUrlData.publicUrl,
    };
  } catch (err: any) {
    return { error: err.message || "Failed to generate video upload URL" };
  }
}
