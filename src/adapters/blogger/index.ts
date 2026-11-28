import type { EntityAdapter, PlatformAdapter, SearchResult } from "../contracts";
import { createMockAdapter } from "../mock";
import type { ApiResponse, ListQuery } from "@/types";
import type { Article, Comparison, Guide, News } from "@/domains/editorial/types";
import { paginateArray } from "@/utils";
import { getBloggerPosts, slugify, type NormalizedBloggerEntry } from "@/lib/blogger-feed";

function hasLabel(entry: NormalizedBloggerEntry, targets: string[]): boolean {
  const normalized = entry.labels.map((l) => slugify(l));
  return targets.some((t) => normalized.includes(slugify(t)));
}

function baseEditorialFields(entry: NormalizedBloggerEntry) {
  return {
    id: entry.id,
    slug: entry.slug,
    status: "Published" as const,
    language: "pt-BR" as const,
    createdAt: entry.publishedAt,
    updatedAt: entry.updatedAt,
    publishedAt: entry.publishedAt,
    title: entry.title,
    excerpt: entry.excerpt,
    coverImage: entry.coverUrl
      ? {
          id: `cover-${entry.slug}`,
          url: entry.coverUrl,
          alt: entry.coverAlt,
          width: 1200,
          height: 675,
        }
      : undefined,
    authorSlug: "grupo-editorial-uniejatec",
    categorySlug: entry.labels[0] ? slugify(entry.labels[0]) : "mecanica-industrial",
  };
}

function toArticle(entry: NormalizedBloggerEntry): Article {
  return {
    ...baseEditorialFields(entry),
    kind: "article",
    readingTime: entry.readingTimeMinutes,
    body: entry.bodyHtmlWithoutLeadImage || entry.html,
  };
}

function toGuide(entry: NormalizedBloggerEntry): Guide {
  const headingCount = (entry.html.match(/<h2[\s>]/gi) ?? []).length;
  return {
    ...baseEditorialFields(entry),
    kind: "guide",
    chapters: Math.max(3, headingCount),
    body: entry.bodyHtmlWithoutLeadImage || entry.html,
  };
}

function toComparison(entry: NormalizedBloggerEntry): Comparison {
  return {
    ...baseEditorialFields(entry),
    kind: "comparison",
    subjects: entry.labels.slice(0, 3),
    body: entry.bodyHtmlWithoutLeadImage || entry.html,
  };
}

function toNews(entry: NormalizedBloggerEntry): News {
  return {
    ...baseEditorialFields(entry),
    kind: "news",
    body: entry.bodyHtmlWithoutLeadImage || entry.html,
  };
}

function mergeBySlug<T extends { slug: string; title: string }>(
  primary: T[],
  fallback: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of primary) map.set(item.slug, item);
  for (const item of fallback) {
    if (!map.has(item.slug)) map.set(item.slug, item);
  }
  return [...map.values()];
}

interface FilterableEditorialItem {
  slug: string;
  title: string;
  excerpt?: string;
  categorySlug?: string;
}

function createMergedEntityAdapter<T extends FilterableEditorialItem>(
  loadBloggerItems: () => Promise<T[]>,
  fallbackAdapter: EntityAdapter<T>
): EntityAdapter<T> {
  return {
    async list(query?: ListQuery): Promise<ApiResponse<T[]>> {
      const bloggerItems = await loadBloggerItems().catch(() => []);
      const sourceItems =
        bloggerItems.length > 0
          ? bloggerItems
          : (await fallbackAdapter.list({ page: 1, limit: 1000 })).data;
      const searchNeedle = query?.search?.trim().toLowerCase();
      const categoryNeedle = query?.category ? slugify(query.category) : undefined;
      const filtered = sourceItems.filter((item) => {
        if (searchNeedle) {
          const matchesTitle = item.title.toLowerCase().includes(searchNeedle);
          const matchesExcerpt = item.excerpt?.toLowerCase().includes(searchNeedle) ?? false;
          if (!matchesTitle && !matchesExcerpt) return false;
        }
        if (categoryNeedle) {
          if (!item.categorySlug || slugify(item.categorySlug) !== categoryNeedle) {
            return false;
          }
        }
        return true;
      });
      const { data, pagination } = paginateArray(
        filtered,
        query?.page ?? 1,
        query?.limit ?? 12
      );
      return { success: true, data, meta: { pagination } };
    },
    async getBySlug(slug: string): Promise<ApiResponse<T | null>> {
      const bloggerItems = await loadBloggerItems().catch(() => []);
      const found = bloggerItems.find((i) => i.slug === slug);
      if (found) return { success: true, data: found };
      return fallbackAdapter.getBySlug(slug);
    },
  };
}

export interface BloggerAdapterOptions {
  loadEntries?: () => Promise<NormalizedBloggerEntry[]>;
}

export function createBloggerPlatformAdapter(
  options?: BloggerAdapterOptions
): PlatformAdapter {
  const mock = createMockAdapter();
  const loadEntries = options?.loadEntries ?? getBloggerPosts;

  const loadArticles = async () => (await loadEntries()).map(toArticle);
  const loadGuides = async () =>
    (await loadEntries())
      .filter((e) => hasLabel(e, ["Guia", "Guia Completo"]))
      .map(toGuide);
  const loadComparisons = async () =>
    (await loadEntries())
      .filter((e) => hasLabel(e, ["Comparativo"]))
      .map(toComparison);
  const loadNews = async () =>
    (await loadEntries())
      .filter((e) => hasLabel(e, ["Notícia", "Noticia"]))
      .map(toNews);

  return {
    ...mock,
    articles: createMergedEntityAdapter(loadArticles, mock.articles),
    guides: createMergedEntityAdapter(loadGuides, mock.guides),
    comparisons: createMergedEntityAdapter(loadComparisons, mock.comparisons),
    news: createMergedEntityAdapter(loadNews, mock.news),
    async search(query: string): Promise<ApiResponse<SearchResult[]>> {
      const q = query.toLowerCase().trim();
      if (!q) return { success: true, data: [] };

      const [bloggerPosts, mockSearch] = await Promise.all([
        loadEntries().catch(() => []),
        mock.search(query),
      ]);

      const bloggerResults: SearchResult[] = bloggerPosts
        .filter(
          (p) =>
            p.title.toLowerCase().includes(q) || p.excerpt.toLowerCase().includes(q)
        )
        .map((p) => ({
          id: p.id,
          slug: p.slug,
          title: p.title,
          excerpt: p.excerpt,
          kind: "article",
          url: `/artigos/${p.slug}`,
        }));

      const seen = new Set<string>();
      const combined: SearchResult[] = [];
      for (const item of [...bloggerResults, ...mockSearch.data]) {
        if (!seen.has(item.url)) {
          seen.add(item.url);
          combined.push(item);
        }
      }

      return { success: true, data: combined };
    },
  };
}
