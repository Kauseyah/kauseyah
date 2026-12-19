import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Calendar, Clock, Tag, User } from "lucide-react";
import { createClient } from "@/utils/supabase/server";
import {
  BLOG_ARTICLE_PROSE_CLASSES,
  decodeBlogContentWithSeo,
  estimateReadingTimeMinutes,
  getBlogWordCount,
  renderSanitizedBlogHtml,
} from "@/lib/blog-content";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://www.kauseyah.com";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug);
  const supabase = await createClient();

  const { data: blog } = await supabase
    .from("blogs")
    .select("title, slug, excerpt, content, meta_title, meta_description, author, cover_image, created_at, updated_at")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();

  if (!blog) {
    return {
      title: "Article Not Found | Kauseyah Journal",
      robots: { index: false, follow: false },
    };
  }

  const { primaryKeyword, coverAlt } = decodeBlogContentWithSeo(blog.content || "");
  const seoTitle = blog.meta_title?.trim() || blog.title;
  const seoDescription =
    blog.meta_description?.trim() ||
    blog.excerpt?.trim() ||
    `Read "${blog.title}" on the Kauseyah Journal.`;
  const canonicalUrl = `${BASE_URL}/blog/${blog.slug}`;
  const authorName = blog.author?.trim() || "Kauseyah Editorial";

  return {
    title: seoTitle,
    description: seoDescription,
    keywords: primaryKeyword ? [primaryKeyword, "Kauseyah", "Indian handloom"] : undefined,
    authors: [{ name: authorName }],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: "article",
      title: seoTitle,
      description: seoDescription,
      url: canonicalUrl,
      siteName: "Kauseyah",
      publishedTime: blog.created_at,
      modifiedTime: blog.updated_at || blog.created_at,
      authors: [authorName],
      images: blog.cover_image
        ? [
            {
              url: blog.cover_image,
              alt: coverAlt || blog.title,
            },
          ]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: seoTitle,
      description: seoDescription,
      images: blog.cover_image ? [blog.cover_image] : undefined,
    },
  };
}

export default async function BlogDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug);
  const supabase = await createClient();

  const { data: blog } = await supabase
    .from("blogs")
    .select("*")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();

  if (!blog) notFound();

  const { primaryKeyword, coverAlt } = decodeBlogContentWithSeo(blog.content || "");
  const sanitizedHtml = renderSanitizedBlogHtml(blog.content || "");
  const readingTimeMinutes = estimateReadingTimeMinutes(blog.content || "");
  const wordCount = getBlogWordCount(blog.content || "");
  const authorName = blog.author?.trim() || "Kauseyah Editorial";
  const canonicalUrl = `${BASE_URL}/blog/${blog.slug}`;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: blog.meta_title?.trim() || blog.title,
    description:
      blog.meta_description?.trim() ||
      blog.excerpt?.trim() ||
      blog.title,
    image: blog.cover_image ? [blog.cover_image] : undefined,
    datePublished: blog.created_at,
    dateModified: blog.updated_at || blog.created_at,
    author: {
      "@type": "Person",
      name: authorName,
    },
    publisher: {
      "@type": "Organization",
      name: "Kauseyah",
      url: BASE_URL,
    },
    keywords: primaryKeyword || undefined,
    wordCount,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonicalUrl,
    },
  };

  return (
    <main className="bg-white min-h-screen pt-32 pb-24">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />

      <article className="max-w-[820px] mx-auto px-6">
        <Link
          href="/blog"
          className="inline-flex items-center gap-2 text-stone-500 hover:text-[#FF6B00] transition-colors mb-8 text-sm font-body"
        >
          <ArrowLeft size={16} /> Back to Blog
        </Link>

        <header className="mb-10">
          {primaryKeyword && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200/70 text-[#9A4E1A] text-xs font-medium tracking-wide uppercase mb-4">
              <Tag size={12} />
              {primaryKeyword}
            </div>
          )}

          <h1 className="font-display text-4xl md:text-5xl text-[#111111] leading-tight mb-6">
            {blog.title}
          </h1>

          {blog.excerpt && (
            <p className="font-body text-lg text-stone-600 leading-relaxed mb-6">
              {blog.excerpt}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-4 text-stone-500 font-body text-sm border-b border-[#FF6B00]/15 pb-6">
            <span className="flex items-center gap-1.5">
              <Calendar size={14} className="text-[#FF6B00]/70" />
              <time dateTime={blog.created_at}>
                {new Date(blog.created_at).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </time>
            </span>
            <span className="w-1 h-1 rounded-full bg-stone-300" />
            <span className="flex items-center gap-1.5">
              <User size={14} className="text-[#FF6B00]/70" />
              {authorName}
            </span>
            <span className="w-1 h-1 rounded-full bg-stone-300" />
            <span className="flex items-center gap-1.5">
              <Clock size={14} className="text-[#FF6B00]/70" />
              {readingTimeMinutes} min read
            </span>
          </div>
        </header>

        {blog.cover_image && (
          <div className="relative w-full aspect-[16/9] mb-12 rounded-2xl overflow-hidden bg-stone-100">
            <Image
              src={blog.cover_image}
              alt={coverAlt || blog.title}
              fill
              priority
              className="object-cover"
            />
          </div>
        )}

        <div
          className={`blog-article-body ${BLOG_ARTICLE_PROSE_CLASSES}`}
          dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
        />
      </article>
    </main>
  );
}
