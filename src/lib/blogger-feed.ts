export interface NormalizedBloggerEntry {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  html: string;
  bodyHtmlWithoutLeadImage: string;
  coverUrl?: string;
  coverAlt: string;
  publishedAt: string;
  updatedAt: string;
  labels: string[];
  authorName: string;
  bloggerUrl?: string;
  readingTimeMinutes: number;
}

interface BloggerFeedJson {
  feed?: {
    entry?: Array<{
      id?: { $t?: string };
      published?: { $t?: string };
      updated?: { $t?: string };
      title?: { $t?: string };
      content?: { $t?: string };
      summary?: { $t?: string };
      category?: Array<{ term?: string }>;
      author?: Array<{ name?: { $t?: string } }>;
      link?: Array<{ rel?: string; href?: string }>;
      media$thumbnail?: { url?: string };
    }>;
  };
}

const DEFAULT_BLOGGER_ORIGIN = "https://mecanica-tec.blogspot.com";
const CACHE_TTL_MS = 5 * 60 * 1000;

let memoryCache: { expiresAt: number; origin: string; items: NormalizedBloggerEntry[] } | null =
  null;

export function clearBloggerFeedCache(): void {
  memoryCache = null;
}

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

export function sanitizeBloggerHtml(rawHtml: string): string {
  const withoutDangerousBlocks = rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[\s\S]*?>/gi, "")
    .replace(/<form[\s\S]*?<\/form>/gi, "");

  const allowedTags = new Set([
    "article",
    "section",
    "div",
    "p",
    "h2",
    "h3",
    "h4",
    "ul",
    "ol",
    "li",
    "strong",
    "b",
    "em",
    "i",
    "blockquote",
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
    "hr",
    "br",
    "span",
    "code",
    "pre",
  ]);

  return withoutDangerousBlocks.replace(
    /<\/?([a-zA-Z0-9-]+)([^>]*)>/g,
    (full, tagName: string, attrs: string) => {
      const tag = tagName.toLowerCase();
      if (!allowedTags.has(tag)) return "";
      if (full.startsWith("</")) return `</${tag}>`;

      const cleanAttrs: string[] = [];
      const attrRegex = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let match: RegExpExecArray | null;
      while ((match = attrRegex.exec(attrs)) !== null) {
        const name = match[1]!.toLowerCase();
        const value = (match[2] ?? match[3] ?? "").trim();
        if (name.startsWith("on") || name === "style") continue;

        if (tag === "a" && name === "href") {
          if (/^(https?:\/\/|\/|#)/i.test(value)) {
            cleanAttrs.push(`href="${value.replace(/"/g, "&quot;")}"`);
            if (/^https?:\/\//i.test(value)) {
              cleanAttrs.push('rel="noopener noreferrer"');
            }
          }
        } else if (tag === "img" && name === "src") {
          if (/^https:\/\/[^"'\s]+$/i.test(value)) {
            cleanAttrs.push(`src="${value.replace(/"/g, "&quot;")}"`);
          }
        } else if (tag === "img" && (name === "alt" || name === "width" || name === "height")) {
          cleanAttrs.push(`${name}="${value.replace(/"/g, "&quot;")}"`);
        }
      }

      if (tag === "img") cleanAttrs.push('loading="lazy"');
      const selfClose = tag === "br" || tag === "hr" || tag === "img" ? " /" : "";
      return `<${tag}${cleanAttrs.length ? " " + cleanAttrs.join(" ") : ""}${selfClose}>`;
    }
  );
}

function extractSlugFromEntry(
  rawHtml: string,
  bloggerUrl: string | undefined,
  title: string
): string {
  const dataSlugMatch = rawHtml.match(/data-slug=["']([a-z0-9-]+)["']/i);
  if (dataSlugMatch?.[1]) return dataSlugMatch[1].toLowerCase();

  if (bloggerUrl) {
    try {
      const pathname = new URL(bloggerUrl).pathname;
      const file = pathname.split("/").filter(Boolean).pop();
      if (file) {
        const clean = file.replace(/\.html?$/i, "").toLowerCase();
        if (clean && /^[a-z0-9-]+$/.test(clean)) return clean;
      }
    } catch {
      // fallback
    }
  }
  return slugify(title);
}

function extractCoverFromEntry(
  rawHtml: string,
  thumbnailUrl?: string
): { url?: string; alt?: string } {
  const imgMatch = rawHtml.match(/<img[^>]*src=["'](https:\/\/[^"']+)["'][^>]*>/i);
  if (imgMatch?.[1]) {
    const altMatch = imgMatch[0].match(/alt=["']([^"']*)["']/i);
    return {
      url: imgMatch[1],
      alt: altMatch?.[1] ? decodeHtmlEntities(altMatch[1]) : undefined,
    };
  }
  if (thumbnailUrl && /^https:\/\//i.test(thumbnailUrl)) {
    return { url: thumbnailUrl.replace(/\/s\d+(-c)?\//, "/s1200/") };
  }
  return {};
}

function extractExcerptFromEntry(rawHtml: string, summaryText?: string): string {
  const dataExcerpt = rawHtml.match(/data-excerpt=["']([^"']+)["']/i);
  if (dataExcerpt?.[1]) return decodeHtmlEntities(dataExcerpt[1]).trim();

  const firstParagraph = rawHtml.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
  const candidate = firstParagraph?.[1]
    ? stripTags(firstParagraph[1])
    : stripTags(summaryText ?? rawHtml);
  if (candidate.length <= 220) return candidate;
  return `${candidate.slice(0, 217).trimEnd()}...`;
}

function removeFirstFigureOrImg(html: string): string {
  const withoutFigure = html.replace(/<figure[^>]*>[\s\S]*?<img[\s\S]*?<\/figure>/i, "");
  if (withoutFigure !== html) return withoutFigure.trim();
  return html.replace(/<img[^>]*>/i, "").trim();
}

export function normalizeBloggerFeed(json: BloggerFeedJson): NormalizedBloggerEntry[] {
  const entries = json.feed?.entry ?? [];
  return entries
    .map<NormalizedBloggerEntry | null>((entry) => {
      const title = decodeHtmlEntities(entry.title?.$t ?? "").trim();
      if (!title) return null;

      const rawHtml = entry.content?.$t ?? entry.summary?.$t ?? "";
      const bloggerUrl = entry.link?.find((l) => l.rel === "alternate")?.href;
      const slug = extractSlugFromEntry(rawHtml, bloggerUrl, title);
      const cleanHtml = sanitizeBloggerHtml(rawHtml);
      const cover = extractCoverFromEntry(rawHtml, entry.media$thumbnail?.url);
      const excerpt = extractExcerptFromEntry(rawHtml, entry.summary?.$t);
      const labels = (entry.category ?? [])
        .map((c) => (c.term ?? "").trim())
        .filter(Boolean);

      const plainWords = stripTags(cleanHtml).split(/\s+/).filter(Boolean).length;
      const readingTimeMinutes = Math.max(2, Math.ceil(plainWords / 200));

      const rawId = entry.id?.$t ?? slug;
      const idMatch = rawId.match(/post-(\d+)/);
      const id = idMatch?.[1] ? `blogger-${idMatch[1]}` : `blogger-${slug}`;

      return {
        id,
        slug,
        title,
        excerpt,
        html: cleanHtml,
        bodyHtmlWithoutLeadImage: removeFirstFigureOrImg(cleanHtml),
        coverUrl: cover.url,
        coverAlt: cover.alt ?? title,
        publishedAt: entry.published?.$t ?? new Date().toISOString(),
        updatedAt: entry.updated?.$t ?? entry.published?.$t ?? new Date().toISOString(),
        labels,
        authorName: entry.author?.[0]?.name?.$t?.trim() || "Grupo Editorial UniEjatec",
        bloggerUrl,
        readingTimeMinutes,
      } satisfies NormalizedBloggerEntry;
    })
    .filter((item): item is NormalizedBloggerEntry => item !== null)
    .sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt));
}

export function getBloggerOrigin(): string {
  return (
    (import.meta.env.VITE_BLOGGER_ORIGIN as string | undefined)?.replace(/\/+$/, "") ||
    DEFAULT_BLOGGER_ORIGIN
  );
}

export async function fetchBloggerPostsFromOrigin(
  origin: string = getBloggerOrigin()
): Promise<NormalizedBloggerEntry[]> {
  const now = Date.now();
  if (memoryCache && memoryCache.origin === origin && memoryCache.expiresAt > now) {
    return memoryCache.items;
  }

  const pageSize = 50;
  const maxPages = 20;
  const allEntries: NonNullable<NonNullable<BloggerFeedJson["feed"]>["entry"]> = [];

  for (let page = 0; page < maxPages; page++) {
    const startIndex = page * pageSize + 1;
    const url = `${origin}/feeds/posts/default?alt=json&max-results=${pageSize}&start-index=${startIndex}`;
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) {
      if (page === 0) {
        throw new Error(`Falha ao ler feed do Blogger (${origin}): HTTP ${response.status}`);
      }
      break;
    }

    const json = (await response.json()) as BloggerFeedJson & {
      feed?: { link?: Array<{ rel?: string; href?: string }> };
    };
    const batch = json.feed?.entry ?? [];
    if (batch.length === 0) break;
    allEntries.push(...batch);

    const hasNext = json.feed?.link?.some((l) => l.rel === "next") ?? false;
    if (!hasNext || batch.length < pageSize) break;
  }

  const seen = new Set<string>();
  const items = normalizeBloggerFeed({ feed: { entry: allEntries } }).filter((item) => {
    if (seen.has(item.slug)) return false;
    seen.add(item.slug);
    return true;
  });
  memoryCache = { origin, items, expiresAt: now + CACHE_TTL_MS };
  return items;
}

export async function getBloggerPosts(): Promise<NormalizedBloggerEntry[]> {
  if (typeof window === "undefined") {
    return fetchBloggerPostsFromOrigin();
  }

  const now = Date.now();
  const origin = getBloggerOrigin();
  if (memoryCache && memoryCache.origin === origin && memoryCache.expiresAt > now) {
    return memoryCache.items;
  }

  const res = await fetch("/api/blogger-feed", { headers: { Accept: "application/json" } });
  if (!res.ok) return [];
  const data = (await res.json()) as { items?: NormalizedBloggerEntry[] };
  const items = Array.isArray(data.items) ? data.items : [];
  memoryCache = { origin, items, expiresAt: now + CACHE_TTL_MS };
  return items;
}
