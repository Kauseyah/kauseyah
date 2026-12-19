"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  Eye,
  FileCode2,
  ImagePlus,
  Loader2,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import { createBlog, updateBlog } from "@/app/actions/blog-actions";
import {
  BLOG_ARTICLE_PROSE_CLASSES,
  decodeBlogContentWithSeo,
  estimateReadingTimeMinutes,
  getBlogWordCount,
  renderSanitizedBlogHtml,
  slugifyBlogTitle,
} from "@/lib/blog-content";

interface BlogRecord {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  content: string;
  meta_title?: string | null;
  meta_description?: string | null;
  author?: string | null;
  published: boolean;
  cover_image?: string | null;
}

interface BlogEditorFormProps {
  mode: "create" | "edit";
  initialBlog?: BlogRecord;
}

export default function BlogEditorForm({ mode, initialBlog }: BlogEditorFormProps) {
  const router = useRouter();
  const decoded = useMemo(
    () => decodeBlogContentWithSeo(initialBlog?.content || ""),
    [initialBlog?.content]
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [activeTab, setActiveTab] = useState<"edit" | "preview">("edit");

  const [title, setTitle] = useState(initialBlog?.title || "");
  const [slug, setSlug] = useState(initialBlog?.slug || "");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [excerpt, setExcerpt] = useState(initialBlog?.excerpt || "");
  const [content, setContent] = useState(decoded.content);
  const [primaryKeyword, setPrimaryKeyword] = useState(decoded.primaryKeyword);
  const [metaTitle, setMetaTitle] = useState(initialBlog?.meta_title || "");
  const [metaDescription, setMetaDescription] = useState(
    initialBlog?.meta_description || ""
  );
  const [author, setAuthor] = useState(initialBlog?.author || "");
  const [published, setPublished] = useState(
    initialBlog ? String(Boolean(initialBlog.published)) : "false"
  );
  const [coverAlt, setCoverAlt] = useState(decoded.coverAlt);
  const [existingImage, setExistingImage] = useState(initialBlog?.cover_image || "");
  const [removeImage, setRemoveImage] = useState(false);

  const effectiveSlug = slug || slugifyBlogTitle(title);
  const previewTitle = metaTitle.trim() || title.trim() || "Your SEO Blog Title";
  const previewDesc =
    metaDescription.trim() ||
    excerpt.trim() ||
    "Add a compelling meta description (120–160 characters) to improve search click-through rates.";

  const wordCount = useMemo(() => getBlogWordCount(content), [content]);
  const readingMinutes = useMemo(
    () => estimateReadingTimeMinutes(content),
    [content]
  );
  const sanitizedPreviewHtml = useMemo(
    () => (activeTab === "preview" ? renderSanitizedBlogHtml(content) : ""),
    [activeTab, content]
  );

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugTouched) {
      setSlug(slugifyBlogTitle(val));
    }
  };

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMsg("");

    const formData = new FormData(event.currentTarget);
    formData.set("title", title);
    formData.set("slug", effectiveSlug);
    formData.set("excerpt", excerpt);
    formData.set("content", content);
    formData.set("primary_keyword", primaryKeyword);
    formData.set("meta_title", metaTitle);
    formData.set("meta_description", metaDescription);
    formData.set("cover_image_alt", coverAlt);
    formData.set("author", author);
    formData.set("published", published);

    if (mode === "edit" && initialBlog) {
      formData.set("existing_image", existingImage);
      formData.set("remove_image", String(removeImage));
    }

    const result =
      mode === "create"
        ? await createBlog(formData)
        : await updateBlog(initialBlog!.id, formData);

    if (result?.error) {
      setErrorMsg(result.error);
      setIsSubmitting(false);
      return;
    }

    toast.success(
      mode === "create" ? "Blog saved successfully!" : "Blog updated successfully!"
    );
    router.push("/admin/blogs");
    router.refresh();
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-5xl mx-auto pb-12">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <Link
            href="/admin/blogs"
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 transition-colors text-slate-400"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-2xl font-semibold text-white tracking-tight">
              {mode === "create" ? "Add Blog Post" : "Edit Blog Post"}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Supports full SEO metadata, Markdown, and pasted Google Doc / HTML articles.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-400 bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-lg">
          <span>{wordCount} words</span>
          <span className="text-slate-700">•</span>
          <span>{readingMinutes} min read</span>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-950/60 text-red-300 p-4 rounded-xl text-sm font-medium border border-red-800/60">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Column */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-sm p-6 space-y-4">
              <h2 className="text-base font-semibold text-white">Content</h2>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  Title (H1) *
                </label>
                <input
                  type="text"
                  name="title"
                  required
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g. 15 Traditional Indian Textiles Every Fashion Lover Should Know"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-sm text-white placeholder-slate-500 transition-all"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-slate-300">
                    URL Slug *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setSlug(slugifyBlogTitle(title));
                      setSlugTouched(false);
                    }}
                    className="text-xs text-orange-400 hover:text-orange-300"
                  >
                    Generate from title
                  </button>
                </div>
                <input
                  type="text"
                  name="slug"
                  required
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value);
                  }}
                  placeholder="15-traditional-indian-textiles"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-sm text-white placeholder-slate-500 transition-all"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Public URL: <span className="text-slate-400">/blog/{effectiveSlug || "..."}</span>
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  Excerpt / Summary
                </label>
                <textarea
                  name="excerpt"
                  rows={3}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="Short summary shown on the /blog listing page and used as fallback meta description..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-sm text-white placeholder-slate-500 transition-all"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                  <label className="block text-sm font-medium text-slate-300">
                    Full Content (HTML or Markdown) *
                  </label>
                  <div className="inline-flex rounded-lg bg-slate-950 p-1 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setActiveTab("edit")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                        activeTab === "edit"
                          ? "bg-orange-600 text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <FileCode2 size={14} /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("preview")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                        activeTab === "preview"
                          ? "bg-orange-600 text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <Eye size={14} /> Preview
                    </button>
                  </div>
                </div>

                {activeTab === "edit" ? (
                  <textarea
                    name="content"
                    rows={18}
                    required
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Paste full HTML (including Google Docs HTML export with <!DOCTYPE html>, <h2>, <div class='brand-note'>) or write Markdown..."
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-sm text-white placeholder-slate-500 font-mono transition-all"
                  />
                ) : (
                  <div className="bg-white rounded-xl p-6 md:p-8 border border-slate-700 max-h-[540px] overflow-y-auto">
                    {sanitizedPreviewHtml ? (
                      <div
                        className={BLOG_ARTICLE_PROSE_CLASSES}
                        dangerouslySetInnerHTML={{ __html: sanitizedPreviewHtml }}
                      />
                    ) : (
                      <p className="text-sm text-stone-400 italic">
                        Nothing to preview yet. Paste HTML or write Markdown in the Edit tab.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* SEO Meta */}
            <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-sm p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-orange-400" />
                <h2 className="text-base font-semibold text-white">SEO Metadata</h2>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  Primary Keyword
                </label>
                <input
                  type="text"
                  name="primary_keyword"
                  value={primaryKeyword}
                  onChange={(e) => setPrimaryKeyword(e.target.value)}
                  placeholder="e.g. Traditional Indian textiles"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-sm text-white placeholder-slate-500 transition-all"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-slate-300">
                    SEO Meta Title
                  </label>
                  <span
                    className={`text-xs ${
                      metaTitle.length > 60 ? "text-amber-400" : "text-slate-500"
                    }`}
                  >
                    {metaTitle.length} / 60 chars
                  </span>
                </div>
                <input
                  type="text"
                  name="meta_title"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  placeholder="Defaults to Title if left blank"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-sm text-white placeholder-slate-500 transition-all"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-slate-300">
                    Meta Description
                  </label>
                  <span
                    className={`text-xs ${
                      metaDescription.length > 160 ? "text-amber-400" : "text-slate-500"
                    }`}
                  >
                    {metaDescription.length} / 160 chars
                  </span>
                </div>
                <textarea
                  name="meta_description"
                  rows={3}
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  placeholder="Discover 15 beautiful traditional Indian textiles, their origins, unique craftsmanship and styling ideas..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-sm text-white placeholder-slate-500 transition-all"
                />
              </div>

              {/* Google Search Preview */}
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 uppercase tracking-wider mb-1">
                  <Search size={12} /> Search Result Preview
                </div>
                <p className="text-xs text-emerald-400 truncate">
                  https://www.kauseyah.com/blog/{effectiveSlug || "your-post-slug"}
                </p>
                <p className="text-base font-medium text-sky-400 leading-snug line-clamp-1">
                  {previewTitle}
                </p>
                <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                  {previewDesc}
                </p>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-sm p-6 space-y-4">
              <h2 className="text-base font-semibold text-white">Publishing</h2>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  Status
                </label>
                <select
                  name="published"
                  value={published}
                  onChange={(e) => setPublished(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-sm text-white transition-all"
                >
                  <option value="false">Draft</option>
                  <option value="true">Published</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  Author
                </label>
                <input
                  type="text"
                  name="author"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="e.g. Shweta Rao, Founder of Kauseyah"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-sm text-white placeholder-slate-500 transition-all"
                />
              </div>
            </div>

            <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-sm p-6 space-y-4">
              <h2 className="text-base font-semibold text-white">Cover Image</h2>

              {existingImage && !removeImage && (
                <div className="space-y-2">
                  <div className="relative aspect-[16/9] rounded-lg overflow-hidden bg-slate-950 border border-slate-800">
                    <Image
                      src={existingImage}
                      alt={coverAlt || title || "Cover preview"}
                      fill
                      className="object-cover"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setRemoveImage(true)}
                    className="inline-flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300"
                  >
                    <Trash2 size={13} /> Remove cover image
                  </button>
                </div>
              )}

              <div className="border-2 border-dashed border-slate-700 hover:border-slate-600 bg-slate-950/50 rounded-lg p-5 flex flex-col items-center justify-center text-center transition-colors">
                <ImagePlus className="text-slate-500 mb-2" size={28} />
                <p className="text-sm text-slate-300 mb-1">
                  {existingImage && !removeImage ? "Replace cover image" : "Upload a cover image"}
                </p>
                <p className="text-xs text-slate-500 mb-3">PNG, JPG, WEBP up to 5MB</p>
                <input
                  type="file"
                  name="image"
                  accept="image/*"
                  className="text-xs w-full text-slate-400 file:mr-3 file:py-2 file:px-3.5 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-slate-300 hover:file:bg-slate-700 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  Cover Image Alt Text (SEO)
                </label>
                <input
                  type="text"
                  name="cover_image_alt"
                  value={coverAlt}
                  onChange={(e) => setCoverAlt(e.target.value)}
                  placeholder="Describe image for Google Images & accessibility"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-sm text-white placeholder-slate-500 transition-all"
                />
              </div>
            </div>

            <div className="bg-slate-900 rounded-xl border border-slate-800 p-6 flex flex-col gap-3">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 bg-orange-600 text-white px-4 py-3 rounded-xl text-sm font-semibold hover:bg-orange-500 disabled:opacity-50 transition-all"
              >
                {isSubmitting && <Loader2 size={16} className="animate-spin" />}
                {mode === "create" ? "Save Blog Post" : "Update Blog Post"}
              </button>
              <Link
                href="/admin/blogs"
                className="w-full text-center px-4 py-2.5 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
              >
                Cancel
              </Link>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
