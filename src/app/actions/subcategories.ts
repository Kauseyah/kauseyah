"use server";

import { createClient } from "@/utils/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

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

export async function createSubcategory(formData: FormData) {
  const name = formData.get("name") as string;
  const category_id = formData.get("category_id") as string;
  let slug = formData.get("slug") as string;
  
  if (!name) {
    return { error: "Name is required" };
  }
  
  if (!category_id) {
    return { error: "Category is required" };
  }
  
  if (!slug) {
    slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
  }

  try {
    const adminClient = await getAdminClient();

    const { error } = await adminClient
      .from("subcategories")
      .insert([{ name, slug, category_id }]);

    if (error) {
      return { error: error.message };
    }

    revalidatePath("/admin/products/subcategories");
    revalidatePath("/admin/products/new");
    return { success: true };
  } catch (error: any) {
    return { error: error.message };
  }
}

export async function deleteSubcategory(id: string) {
  try {
    const adminClient = await getAdminClient();

    const { error } = await adminClient
      .from("subcategories")
      .delete()
      .eq("id", id);

    if (error) {
      return { error: error.message };
    }

    revalidatePath("/admin/products/subcategories");
    revalidatePath("/admin/products/new");
    return { success: true };
  } catch (error: any) {
    return { error: error.message };
  }
}

export async function updateSubcategory(
  id: string,
  payload: { name: string; slug?: string; category_id?: string }
) {
  const name = (payload.name || "").trim();
  let slug = (payload.slug || "").trim();
  const nextCategoryIdInput = (payload.category_id || "").trim();

  if (!id) {
    return { error: "Subcategory ID is required" };
  }

  if (!name) {
    return { error: "Name is required" };
  }

  if (!slug) {
    slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");
  } else {
    slug = slug
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");
  }

  if (!slug) {
    return { error: "Valid slug could not be generated" };
  }

  try {
    const adminClient = await getAdminClient();

    const { data: existing, error: fetchError } = await adminClient
      .from("subcategories")
      .select("id, name, category_id")
      .eq("id", id)
      .single();

    if (fetchError || !existing) {
      return { error: fetchError?.message || "Subcategory not found" };
    }

    const nextCategoryId = nextCategoryIdInput || existing.category_id;

    const { error } = await adminClient
      .from("subcategories")
      .update({
        name,
        slug,
        category_id: nextCategoryId,
      })
      .eq("id", id);

    if (error) {
      return { error: error.message };
    }

    // Keep product subcategory name references in sync when renamed or moved
    if (existing.name !== name || existing.category_id !== nextCategoryId) {
      await adminClient
        .from("products")
        .update({
          subcategory: name,
          category_id: nextCategoryId,
        })
        .eq("category_id", existing.category_id)
        .eq("subcategory", existing.name);
    }

    revalidatePath("/admin/products/subcategories");
    revalidatePath("/admin/products/new");
    revalidatePath("/admin/products");
    revalidatePath("/collections");
    return { success: true };
  } catch (error: any) {
    return { error: error.message };
  }
}
