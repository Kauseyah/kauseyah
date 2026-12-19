"use client";

import { useEffect, useState, use } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import BlogEditorForm from "@/components/admin/BlogEditorForm";

export default function EditBlogPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const [blog, setBlog] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadBlog() {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("blogs")
        .select("*")
        .eq("id", resolvedParams.id)
        .single();

      if (data) {
        setBlog(data);
      } else if (error) {
        setErrorMsg(error.message);
      }
      setIsLoading(false);
    }
    loadBlog();
  }, [resolvedParams.id]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="animate-spin text-orange-400" size={32} />
      </div>
    );
  }

  if (!blog) {
    return (
      <div className="p-8 text-center text-slate-400">
        {errorMsg || "Blog post not found."}
      </div>
    );
  }

  return <BlogEditorForm mode="edit" initialBlog={blog} />;
}
