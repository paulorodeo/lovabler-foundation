import { afterEach, describe, expect, it } from "bun:test";
import { createBloggerPlatformAdapter } from "@/adapters/blogger";
import {
  clearBloggerFeedCache,
  fetchBloggerPostsFromOrigin,
  sanitizeBloggerHtml,
} from "@/lib/blogger-feed";
import { createRepositories } from "@/repositories";
import { createServices } from "@/services";

function makeBloggerRawEntry(index: number, total: number) {
  const dayOffset = total - index;
  const published = new Date(Date.UTC(2026, 0, 1 + dayOffset, 12, 0, 0)).toISOString();
  const slug = `artigo-mecanica-${String(index).padStart(2, "0")}`;
  const category = index % 2 === 0 ? "Manutenção Industrial" : "Usinagem CNC";
  return {
    id: { $t: `tag:blogger.com,1999:blog-1.post-${1000 + index}` },
    published: { $t: published },
    updated: { $t: published },
    title: { $t: `Artigo Técnico ${index} — ${category}` },
    content: {
      $t: `<article data-slug="${slug}"><figure><img src="https://blogger.googleusercontent.com/img/${slug}.jpg" alt="Capa ${index}" /></figure><p>Resumo técnico do artigo ${index} sobre ${category.toLowerCase()}.</p><h2>Detalhes técnicos</h2><p>Conteúdo aprofundado do artigo ${index}.</p></article>`,
    },
    category: [{ term: category }],
    author: [{ name: { $t: "Grupo Editorial UniEjatec" } }],
    link: [{ rel: "alternate", href: `https://mecanica-tec.blogspot.com/2026/01/${slug}.html` }],
  };
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  clearBloggerFeedCache();
});

function mockPaginatedBloggerFeed(totalPosts: number, origin = "https://mock-blogger.test") {
  const allEntries = Array.from({ length: totalPosts }, (_, i) =>
    makeBloggerRawEntry(i + 1, totalPosts),
  );

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const maxResults = Number(url.searchParams.get("max-results") ?? "50");
    const startIndex = Number(url.searchParams.get("start-index") ?? "1");
    const sliceStart = Math.max(0, startIndex - 1);
    const batch = allEntries.slice(sliceStart, sliceStart + maxResults);
    const hasNext = sliceStart + maxResults < allEntries.length;

    return new Response(
      JSON.stringify({
        feed: {
          entry: batch,
          link: hasNext
            ? [{ rel: "next", href: `${origin}/feeds/posts/default?alt=json&start-index=${startIndex + maxResults}` }]
            : [],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  return origin;
}

describe("Integração Blogger Adapter + paginação", () => {
  it("recupera 27/27 artigos e permite alcançar todos pelas 3 páginas de 12 itens", async () => {
    const origin = mockPaginatedBloggerFeed(27);
    const services = createServices(
      createRepositories(
        createBloggerPlatformAdapter({
          loadEntries: () => fetchBloggerPostsFromOrigin(origin),
        }),
      ),
    );

    const p1 = await services.listArticles({ page: 1, limit: 12 });
    const p2 = await services.listArticles({ page: 2, limit: 12 });
    const p3 = await services.listArticles({ page: 3, limit: 12 });
    const p4 = await services.listArticles({ page: 4, limit: 12 });

    expect(p1.data).toHaveLength(12);
    expect(p2.data).toHaveLength(12);
    expect(p3.data).toHaveLength(3);
    expect(p4.data).toHaveLength(0);

    expect(p1.meta?.pagination).toEqual({
      page: 1,
      limit: 12,
      total: 27,
      totalPages: 3,
      hasNext: true,
      hasPrevious: false,
    });
    expect(p2.meta?.pagination).toEqual({
      page: 2,
      limit: 12,
      total: 27,
      totalPages: 3,
      hasNext: true,
      hasPrevious: true,
    });
    expect(p3.meta?.pagination).toEqual({
      page: 3,
      limit: 12,
      total: 27,
      totalPages: 3,
      hasNext: false,
      hasPrevious: true,
    });
    expect(p4.meta?.pagination?.totalPages).toBe(3);

    const allSlugs = new Set([...p1.data, ...p2.data, ...p3.data].map((a) => a.slug));
    expect(allSlugs.size).toBe(27);

    const firstArticle = await services.getArticle(p1.data[0]!.slug);
    const lastArticle = await services.getArticle(p3.data[2]!.slug);
    expect(firstArticle.data?.slug).toBe(p1.data[0]!.slug);
    expect(firstArticle.data?.coverImage?.url).toContain("https://blogger.googleusercontent.com/img/");
    expect(lastArticle.data?.slug).toBe(p3.data[2]!.slug);
  });

  it("recupera mais de 50 artigos (65 artigos em múltiplos lotes do feed) e pagina corretamente", async () => {
    const origin = mockPaginatedBloggerFeed(65);
    const services = createServices(
      createRepositories(
        createBloggerPlatformAdapter({
          loadEntries: () => fetchBloggerPostsFromOrigin(origin),
        }),
      ),
    );

    const page1 = await services.listArticles({ page: 1, limit: 12 });
    const middlePage = await services.listArticles({ page: 3, limit: 12 });
    const lastPage = await services.listArticles({ page: 6, limit: 12 });
    const invalidPage = await services.listArticles({ page: 7, limit: 12 });

    expect(page1.meta?.pagination).toEqual({
      page: 1,
      limit: 12,
      total: 65,
      totalPages: 6,
      hasNext: true,
      hasPrevious: false,
    });
    expect(middlePage.data).toHaveLength(12);
    expect(middlePage.meta?.pagination).toEqual({
      page: 3,
      limit: 12,
      total: 65,
      totalPages: 6,
      hasNext: true,
      hasPrevious: true,
    });
    expect(lastPage.data).toHaveLength(5);
    expect(lastPage.meta?.pagination).toEqual({
      page: 6,
      limit: 12,
      total: 65,
      totalPages: 6,
      hasNext: false,
      hasPrevious: true,
    });
    expect(invalidPage.data).toEqual([]);

    const collected = new Set<string>();
    for (let page = 1; page <= 6; page++) {
      const res = await services.listArticles({ page, limit: 12 });
      for (const article of res.data) collected.add(article.slug);
    }
    expect(collected.size).toBe(65);
  });

  it("aplica filtros de busca e categoria preservando paginação coerente", async () => {
    const origin = mockPaginatedBloggerFeed(27);
    const services = createServices(
      createRepositories(
        createBloggerPlatformAdapter({
          loadEntries: () => fetchBloggerPostsFromOrigin(origin),
        }),
      ),
    );

    // Artigos ímpares (1, 3, ..., 27) = 14 artigos em "Usinagem CNC" -> 2 páginas (12 + 2)
    const filteredP1 = await services.listArticles({
      page: 1,
      limit: 12,
      search: "Usinagem CNC",
    });
    const filteredP2 = await services.listArticles({
      page: 2,
      limit: 12,
      search: "Usinagem CNC",
    });

    expect(filteredP1.data).toHaveLength(12);
    expect(filteredP1.meta?.pagination?.total).toBe(14);
    expect(filteredP1.meta?.pagination?.totalPages).toBe(2);
    expect(filteredP2.data).toHaveLength(2);
    expect(filteredP2.meta?.pagination?.hasNext).toBe(false);

    const byCategory = await services.listArticles({
      page: 1,
      limit: 12,
      category: "manutencao-industrial",
    });
    // Artigos pares (2, 4, ..., 26) = 13 artigos -> 2 páginas (12 + 1)
    expect(byCategory.meta?.pagination?.total).toBe(13);
    expect(byCategory.meta?.pagination?.totalPages).toBe(2);
  });

  it("sanitiza tags perigosas e atributos inline no HTML do Blogger", () => {
    const dirty =
      '<p onclick="alert(1)" style="color:red">Texto seguro</p><script>evil()</script><a href="https://mecanica.tec.br">Link</a>';
    const clean = sanitizeBloggerHtml(dirty);
    expect(clean).not.toContain("<script>");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("style=");
    expect(clean).toContain('rel="noopener noreferrer"');
    expect(clean).toContain("Texto seguro");
  });
});
