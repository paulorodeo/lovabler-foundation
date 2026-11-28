import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PaginationNav } from "@/components/ui/pagination-nav";
import { HubPage } from "@/features/hub-page";
import { buildPaginatedHref } from "@/lib/pagination";
import serverHandler from "@/server";

describe("Renderização SSR da interface de paginação", () => {
  it("renderiza navegação Anterior/Próxima, páginas numeradas e preservação de filtros", () => {
    const html = renderToStaticMarkup(
      createElement(PaginationNav, {
        pagination: {
          page: 2,
          limit: 12,
          total: 27,
          totalPages: 3,
          hasNext: true,
          hasPrevious: true,
        },
        buildHref: (page) => buildPaginatedHref("/artigos", page, { busca: "torno" }),
        itemLabelPlural: "artigos",
      }),
    );

    expect(html).toContain('aria-label="Paginação"');
    expect(html).toContain("Mostrando 13–24 de 27 artigos · Página 2 de 3");
    expect(html).toContain('href="/artigos?busca=torno"');
    expect(html).toContain('href="/artigos?busca=torno&amp;pagina=2"');
    expect(html).toContain('href="/artigos?busca=torno&amp;pagina=3"');
    expect(html).toContain('rel="prev"');
    expect(html).toContain('rel="next"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("Anterior");
    expect(html).toContain("Próxima");
  });

  it("desabilita Próxima na última página e Anterior na primeira página", () => {
    const firstHtml = renderToStaticMarkup(
      createElement(PaginationNav, {
        pagination: {
          page: 1,
          limit: 12,
          total: 27,
          totalPages: 3,
          hasNext: true,
          hasPrevious: false,
        },
        buildHref: (page) => buildPaginatedHref("/artigos", page),
        itemLabelPlural: "artigos",
      }),
    );
    expect(firstHtml).toContain('aria-disabled="true"');
    expect(firstHtml).toContain('rel="next"');
    expect(firstHtml).not.toContain('rel="prev"');

    const lastHtml = renderToStaticMarkup(
      createElement(PaginationNav, {
        pagination: {
          page: 6,
          limit: 12,
          total: 65,
          totalPages: 6,
          hasNext: false,
          hasPrevious: true,
        },
        buildHref: (page) => buildPaginatedHref("/artigos", page),
        itemLabelPlural: "artigos",
      }),
    );
    expect(lastHtml).toContain("Mostrando 61–65 de 65 artigos · Página 6 de 6");
    expect(lastHtml).toContain('rel="prev"');
    expect(lastHtml).not.toContain('rel="next"');
  });

  it("renderiza estado adequado para página inexistente com links de recuperação", () => {
    const html = renderToStaticMarkup(
      createElement(HubPage, {
        overline: "Editorial",
        title: "Artigos",
        description: "Artigos técnicos.",
        hrefPrefix: "/artigos",
        isLoading: false,
        isError: false,
        items: [],
        outOfRangePage: {
          requestedPage: 99,
          totalPages: 3,
          firstPageHref: "/artigos",
          lastPageHref: "/artigos?pagina=3",
        },
      }),
    );

    expect(html).toContain("Página não encontrada");
    expect(html).toContain("A página 99 não existe");
    expect(html).toContain('href="/artigos"');
    expect(html).toContain('href="/artigos?pagina=3"');
  });
});

describe("Isolamento de staging no Worker (src/server.ts)", () => {
  const stagingEnv = {
    DEPLOYMENT_ENV: "staging",
    PUBLIC_SITE_URL: "https://mecanica-tec-staging.uniejatec.workers.dev",
  };

  it("bloqueia indexação em /robots.txt com Disallow: / e X-Robots-Tag noindex", async () => {
    const res = await serverHandler.fetch(
      new Request("https://mecanica-tec-staging.uniejatec.workers.dev/robots.txt"),
      stagingEnv,
      {},
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("User-agent: *\nDisallow: /\n");
    expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
  });

  it("bloqueia /sitemap.xml com HTTP 404 e X-Robots-Tag noindex em staging", async () => {
    const res = await serverHandler.fetch(
      new Request("https://mecanica-tec-staging.uniejatec.workers.dev/sitemap.xml"),
      stagingEnv,
      {},
    );
    expect(res.status).toBe(404);
    expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
  });

  it("detecta DEPLOYMENT_ENV=staging via request.runtime.cloudflare.env (formato Nitro)", async () => {
    const req = new Request("https://mecanica-tec-staging.uniejatec.workers.dev/robots.txt") as Request & {
      runtime?: { cloudflare?: { env?: Record<string, string> } };
    };
    req.runtime = { cloudflare: { env: stagingEnv } };

    const res = await serverHandler.fetch(req);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("User-agent: *\nDisallow: /\n");
    expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
  });

  it("detecta DEPLOYMENT_ENV=staging via globalThis.__env__ (fallback Nitro)", async () => {
    const globalRef = globalThis as { __env__?: Record<string, string> };
    const previous = globalRef.__env__;
    globalRef.__env__ = stagingEnv;
    try {
      const res = await serverHandler.fetch(
        new Request("https://mecanica-tec-staging.uniejatec.workers.dev/sitemap.xml"),
      );
      expect(res.status).toBe(404);
      expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
    } finally {
      globalRef.__env__ = previous;
    }
  });
});
