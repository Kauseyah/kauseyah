"use server";

import { createClient } from "@/utils/supabase/server";
import { revalidatePath } from "next/cache";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { encodeBlogContentWithSeo, slugifyBlogTitle } from "@/lib/blog-content";

async function getAdminClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { data: roleData } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .single();

  if (roleData?.role !== "admin") {
    throw new Error("Unauthorized. Admin privileges required.");
  }

  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function createBlog(formData: FormData) {
  try {
    const adminClient = await getAdminClient();

    const title = ((formData.get("title") as string) || "").trim();
    const rawSlug = ((formData.get("slug") as string) || "").trim();
    const slug = slugifyBlogTitle(rawSlug || title);
    const excerpt = ((formData.get("excerpt") as string) || "").trim() || null;
    const rawContent = (formData.get("content") as string) || "";
    const meta_title = ((formData.get("meta_title") as string) || "").trim() || null;
    const meta_description =
      ((formData.get("meta_description") as string) || "").trim() || null;
    const primaryKeyword = ((formData.get("primary_keyword") as string) || "").trim();
    const coverAlt = ((formData.get("cover_image_alt") as string) || "").trim();
    const author = ((formData.get("author") as string) || "").trim() || null;
    const published = formData.get("published") === "true";

    if (!title) return { error: "Title is required." };
    if (!slug) return { error: "Valid slug is required." };
    if (!rawContent.trim()) return { error: "Content is required." };

    const content = encodeBlogContentWithSeo(rawContent, {
      primaryKeyword,
      coverAlt,
    });

    const imageFile = formData.get("image") as File | null;
    let cover_image: string | null = null;

    if (imageFile && imageFile.size > 0) {
      const fileExt = imageFile.name.split(".").pop() || "jpg";
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
      const { error: uploadError } = await adminClient.storage
        .from("blogs")
        .upload(`covers/${fileName}`, imageFile);

      if (uploadError) {
        return { error: `Image upload failed: ${uploadError.message}` };
      }

      const { data: publicUrlData } = adminClient.storage
        .from("blogs")
        .getPublicUrl(`covers/${fileName}`);

      cover_image = publicUrlData.publicUrl;
    }

    const { data, error } = await adminClient
      .from("blogs")
      .insert([
        {
          title,
          slug,
          excerpt,
          content,
          meta_title,
          meta_description,
          author,
          published,
          cover_image,
        },
      ])
      .select();

    if (error) return { error: error.message };

    revalidatePath("/admin/blogs");
    revalidatePath("/blog");
    revalidatePath(`/blog/${slug}`);
    revalidatePath("/sitemap.xml");
    return { success: true, data };
  } catch (err: any) {
    return { error: err?.message || "Failed to create blog post." };
  }
}

export async function updateBlog(id: string, formData: FormData) {
  try {
    const adminClient = await getAdminClient();

    const title = ((formData.get("title") as string) || "").trim();
    const rawSlug = ((formData.get("slug") as string) || "").trim();
    const slug = slugifyBlogTitle(rawSlug || title);
    const excerpt = ((formData.get("excerpt") as string) || "").trim() || null;
    const rawContent = (formData.get("content") as string) || "";
    const meta_title = ((formData.get("meta_title") as string) || "").trim() || null;
    const meta_description =
      ((formData.get("meta_description") as string) || "").trim() || null;
    const primaryKeyword = ((formData.get("primary_keyword") as string) || "").trim();
    const coverAlt = ((formData.get("cover_image_alt") as string) || "").trim();
    const author = ((formData.get("author") as string) || "").trim() || null;
    const published = formData.get("published") === "true";

    if (!title) return { error: "Title is required." };
    if (!slug) return { error: "Valid slug is required." };
    if (!rawContent.trim()) return { error: "Content is required." };

    const content = encodeBlogContentWithSeo(rawContent, {
      primaryKeyword,
      coverAlt,
    });

    const imageFile = formData.get("image") as File | null;
    const removeImage = formData.get("remove_image") === "true";
    let cover_image: string | null = removeImage
      ? null
      : ((formData.get("existing_image") as string) || "").trim() || null;

    if (imageFile && imageFile.size > 0) {
      const fileExt = imageFile.name.split(".").pop() || "jpg";
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
      const { error: uploadError } = await adminClient.storage
        .from("blogs")
        .upload(`covers/${fileName}`, imageFile);

      if (uploadError) {
        return { error: `Image upload failed: ${uploadError.message}` };
      }

      const { data: publicUrlData } = adminClient.storage
        .from("blogs")
        .getPublicUrl(`covers/${fileName}`);

      cover_image = publicUrlData.publicUrl;
    }

    const { data, error } = await adminClient
      .from("blogs")
      .update({
        title,
        slug,
        excerpt,
        content,
        meta_title,
        meta_description,
        author,
        published,
        cover_image,
      })
      .eq("id", id)
      .select();

    if (error) return { error: error.message };

    revalidatePath("/admin/blogs");
    revalidatePath("/blog");
    revalidatePath(`/blog/${slug}`);
    revalidatePath("/sitemap.xml");
    return { success: true, data };
  } catch (err: any) {
    return { error: err?.message || "Failed to update blog post." };
  }
}

export async function deleteBlog(id: string) {
  const adminClient = await getAdminClient();
  const { error } = await adminClient.from("blogs").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/blogs");
  revalidatePath("/blog");
  revalidatePath("/sitemap.xml");
  return { success: true };
}

export async function toggleBlogStatus(id: string, published: boolean) {
  const adminClient = await getAdminClient();
  const { error } = await adminClient.from("blogs").update({ published }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/blogs");
  revalidatePath("/blog");
  revalidatePath("/sitemap.xml");
  return { success: true };
}
