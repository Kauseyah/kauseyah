import sanitizeHtml from "sanitize-html";

export interface BlogSeoExtras {
  primaryKeyword?: string;
  coverAlt?: string;
}

const SEO_MARKER_REGEX = /^<!--\s*kauseyah-seo:(\{[\s\S]*?\})\s*-->\r?\n?/;

export function slugifyBlogTitle(input: string): string {
  return (input || "")
    .toLowerCase()
    .trim()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

export function encodeBlogContentWithSeo(
  rawContent: string,
  seo: BlogSeoExtras
): string {
  const cleanBody = decodeBlogContentWithSeo(rawContent).content;
  const primaryKeyword = (seo.primaryKeyword || "").trim();
  const coverAlt = (seo.coverAlt || "").trim();

  if (!primaryKeyword && !coverAlt) {
    return cleanBody;
  }

  const payload: BlogSeoExtras = {};
  if (primaryKeyword) payload.primaryKeyword = primaryKeyword;
  if (coverAlt) payload.coverAlt = coverAlt;

  return `<!-- kauseyah-seo:${JSON.stringify(payload)} -->\n${cleanBody}`;
}

export function decodeBlogContentWithSeo(storedContent: string): {
  content: string;
  primaryKeyword: string;
  coverAlt: string;
} {
  const raw = storedContent || "";
  const match = raw.match(SEO_MARKER_REGEX);
  if (!match) {
    return { content: raw, primaryKeyword: "", coverAlt: "" };
  }

  let primaryKeyword = "";
  let coverAlt = "";
  try {
    const parsed = JSON.parse(match[1]) as BlogSeoExtras;
    primaryKeyword = typeof parsed.primaryKeyword === "string" ? parsed.primaryKeyword : "";
    coverAlt = typeof parsed.coverAlt === "string" ? parsed.coverAlt : "";
  } catch {
    // Ignore malformed marker
  }

  return {
    content: raw.slice(match[0].length),
    primaryKeyword,
    coverAlt,
  };
}

/**
 * Extracts inner article/body HTML when an admin pastes a full HTML document
 * (such as a Google Docs / HTML export containing <!DOCTYPE html>, <head>, <style>, <body>).
 */
export function extractArticleBodyFromHtml(raw: string): string {
  let content = (raw || "").trim();
  if (!content) return "";

  const hasFullDoc =
    /<!doctype\s+html/i.test(content) ||
    /<html[\s>]/i.test(content) ||
    /<body[\s>]/i.test(content);

  if (hasFullDoc) {
    const bodyMatch = content.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyMatch) {
      content = bodyMatch[1].trim();
    } else {
      content = content
        .replace(/<!doctype[^>]*>/gi, "")
        .replace(/<head[^>]*>[\s\S]*?<\/head>/gi, "")
        .replace(/<\/?(html|body)[^>]*>/gi, "")
        .trim();
    }
  }

  // Strip embedded <style> and <script> blocks before sanitization
  content = content
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .trim();

  // Demote inner <h1> tags to <h2> so the page keeps a single canonical <h1> for SEO
  content = content
    .replace(/<h1\b[^>]*>/gi, "<h2>")
    .replace(/<\/h1>/gi, "</h2>");

  return content;
}

function escapeInlineHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatInlineMarkdown(text: string): string {
  let out = escapeInlineHtml(text);
  // Images ![alt](url)
  out = out.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/g, '<img src="$2" alt="$1" loading="lazy" />');
  // Links [label](url)
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
  // Bold **text**
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  // Italic *text*
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  // Inline code `code`
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  return out;
}

export function markdownToHtml(markdown: string): string {
  const lines = (markdown || "").replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      html.push("</ul>");
      inUl = false;
    }
    if (inOl) {
      html.push("</ol>");
      inOl = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeLists();
      continue;
    }

    if (/^---+$/.test(line)) {
      closeLists();
      html.push("<hr />");
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      closeLists();
      // Demote # to <h2> so page keeps a single <h1>
      const level = Math.max(2, Math.min(6, headingMatch[1].length));
      html.push(`<h${level}>${formatInlineMarkdown(headingMatch[2])}</h${level}>`);
      continue;
    }

    if (line.startsWith("> ")) {
      closeLists();
      html.push(`<blockquote><p>${formatInlineMarkdown(line.slice(2))}</p></blockquote>`);
      continue;
    }

    const ulMatch = line.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (inOl) {
        html.push("</ol>");
        inOl = false;
      }
      if (!inUl) {
        html.push("<ul>");
        inUl = true;
      }
      html.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (inUl) {
        html.push("</ul>");
        inUl = false;
      }
      if (!inOl) {
        html.push("<ol>");
        inOl = true;
      }
      html.push(`<li>${formatInlineMarkdown(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    html.push(`<p>${formatInlineMarkdown(line)}</p>`);
  }

  closeLists();
  return html.join("\n");
}

function looksLikeHtml(content: string): boolean {
  return /<(article|section|header|div|p|h[1-6]|ul|ol|li|blockquote|table|figure|img|a|br|hr)\b[^>]*>/i.test(
    content
  );
}

export function renderSanitizedBlogHtml(storedContent: string): string {
  const { content } = decodeBlogContentWithSeo(storedContent);
  const trimmed = content.trim();
  if (!trimmed) return "";

  const htmlInput = looksLikeHtml(trimmed)
    ? extractArticleBodyFromHtml(trimmed)
    : markdownToHtml(trimmed);

  return sanitizeHtml(htmlInput, {
    allowedTags: [
      "article",
      "section",
      "header",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "p",
      "br",
      "hr",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "blockquote",
      "ul",
      "ol",
      "li",
      "a",
      "img",
      "figure",
      "figcaption",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "div",
      "span",
      "code",
      "pre",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel", "title", "class"],
      img: ["src", "alt", "title", "width", "height", "loading", "class"],
      div: ["class"],
      span: ["class"],
      p: ["class"],
      h2: ["class", "id"],
      h3: ["class", "id"],
      h4: ["class", "id"],
      section: ["class"],
      article: ["class"],
      header: ["class"],
      blockquote: ["class"],
      ul: ["class"],
      ol: ["class"],
      table: ["class"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href || "";
        const isExternal = /^https?:\/\//i.test(href) && !href.includes("kauseyah.com");
        return {
          tagName,
          attribs: {
            ...attribs,
            ...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {}),
          },
        };
      },
    },
  });
}

export const BLOG_ARTICLE_PROSE_CLASSES =
  "text-stone-800 " +
  "[&_h2]:font-display [&_h2]:text-2xl md:[&_h2]:text-[1.65rem] [&_h2]:font-semibold [&_h2]:leading-snug [&_h2]:text-[#8c2f39] [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:pt-6 [&_h2]:border-t [&_h2]:border-stone-200 " +
  "[&_h2.section]:text-[#111111] [&_h2.section]:text-2xl md:[&_h2.section]:text-[1.8rem] " +
  "[&_h3]:font-display [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-stone-900 [&_h3]:mt-7 [&_h3]:mb-2 " +
  "[&_h4]:font-display [&_h4]:text-lg [&_h4]:font-semibold [&_h4]:text-stone-900 [&_h4]:mt-5 [&_h4]:mb-2 " +
  "[&_p]:font-body [&_p]:text-base md:[&_p]:text-[1.0625rem] [&_p]:leading-[1.8] [&_p]:text-stone-700 [&_p]:mb-4 " +
  "[&_.intro>p:first-child]:text-lg md:[&_.intro>p:first-child]:text-[1.15rem] [&_.intro>p:first-child]:text-stone-800 " +
  "[&_strong]:font-semibold [&_strong]:text-stone-900 " +
  "[&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-5 [&_ul]:space-y-1.5 " +
  "[&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-5 [&_ol]:space-y-1.5 " +
  "[&_li]:text-stone-700 [&_li]:leading-relaxed " +
  "[&_a]:text-[#C85A17] [&_a]:underline [&_a]:underline-offset-4 hover:[&_a]:text-[#FF6B00] " +
  "[&_blockquote]:border-l-4 [&_blockquote]:border-[#FF6B00] [&_blockquote]:bg-amber-50/50 [&_blockquote]:py-3 [&_blockquote]:px-5 [&_blockquote]:my-6 [&_blockquote]:rounded-r-lg [&_blockquote_p]:mb-0 " +
  "[&_img]:rounded-xl [&_img]:my-8 [&_img]:w-full [&_img]:h-auto " +
  "[&_.eyebrow]:text-xs [&_.eyebrow]:uppercase [&_.eyebrow]:tracking-[0.14em] [&_.eyebrow]:text-[#9A4E1A] [&_.eyebrow]:font-semibold [&_.eyebrow]:mb-2 " +
  "[&_.byline]:text-sm [&_.byline]:text-stone-500 [&_.byline]:italic [&_.byline]:mb-6 " +
  "[&_.brand-note]:my-6 [&_.brand-note]:p-5 [&_.brand-note]:rounded-r-xl [&_.brand-note]:bg-[#f7f1e8] [&_.brand-note]:border-l-4 [&_.brand-note]:border-[#8c2f39] [&_.brand-note_p]:m-0 [&_.brand-note_p]:text-stone-800 " +
  "[&_.closing]:mt-10 [&_.closing]:p-6 [&_.closing]:rounded-2xl [&_.closing]:bg-[#f7f1e8] [&_.closing]:border [&_.closing]:border-stone-200 [&_.closing_h2]:mt-0 [&_.closing_h2]:pt-0 [&_.closing_h2]:border-t-0 [&_.closing_p:last-child]:mb-0";

export function getBlogWordCount(storedContent: string): number {
  const sanitized = renderSanitizedBlogHtml(storedContent);
  const plain = sanitized.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!plain) return 0;
  return plain.split(" ").length;
}

export function estimateReadingTimeMinutes(storedContent: string): number {
  const words = getBlogWordCount(storedContent);
  return Math.max(1, Math.ceil(words / 200));
}
