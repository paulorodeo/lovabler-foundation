import { describe, expect, it } from "bun:test";
import { routes } from "@/config/routes.config";
import {
  buildPaginatedHref,
  buildPaginatedHubHead,
  DEFAULT_PAGE_SIZE,
  getPaginationItems,
  getPaginationRange,
  getRequestedPage,
  isPageOutOfRange,
  parseArticlesSearch,
  parsePageParam,
} from "@/lib/pagination";
import { paginateArray } from "@/utils";

function makeItems(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `item-${index + 1}`,
    slug: `artigo-${index + 1}`,
    title: `Artigo ${index + 1}`,
  }));
}

describe("paginateArray e cálculo de paginação", () => {
  it("pagina corretamente 27 artigos em 3 páginas (12 + 12 + 3)", () => {
    const items = makeItems(27);

    const page1 = paginateArray(items, 1, DEFAULT_PAGE_SIZE);
    expect(page1.data).toHaveLength(12);
    expect(page1.data[0]?.slug).toBe("artigo-1");
    expect(page1.data[11]?.slug).toBe("artigo-12");
    expect(page1.pagination).toEqual({
      page: 1,
      limit: 12,
      total: 27,
      totalPages: 3,
      hasNext: true,
      hasPrevious: false,
    });

    const page2 = paginateArray(items, 2, DEFAULT_PAGE_SIZE);
    expect(page2.data).toHaveLength(12);
    expect(page2.data[0]?.slug).toBe("artigo-13");
    expect(page2.data[11]?.slug).toBe("artigo-24");
    expect(page2.pagination).toEqual({
      page: 2,
      limit: 12,
      total: 27,
      totalPages: 3,
      hasNext: true,
      hasPrevious: true,
    });

    const page3 = paginateArray(items, 3, DEFAULT_PAGE_SIZE);
    expect(page3.data).toHaveLength(3);
    expect(page3.data[0]?.slug).toBe("artigo-25");
    expect(page3.data[2]?.slug).toBe("artigo-27");
    expect(page3.pagination).toEqual({
      page: 3,
      limit: 12,
      total: 27,
      totalPages: 3,
      hasNext: false,
      hasPrevious: true,
    });
  });

  it("pagina corretamente mais de 50 artigos (65 artigos em 6 páginas)", () => {
    const items = makeItems(65);

    const middle = paginateArray(items, 3, DEFAULT_PAGE_SIZE);
    expect(middle.data).toHaveLength(12);
    expect(middle.data[0]?.slug).toBe("artigo-25");
    expect(middle.data[11]?.slug).toBe("artigo-36");
    expect(middle.pagination).toEqual({
      page: 3,
      limit: 12,
      total: 65,
      totalPages: 6,
      hasNext: true,
      hasPrevious: true,
    });

    const last = paginateArray(items, 6, DEFAULT_PAGE_SIZE);
    expect(last.data).toHaveLength(5);
    expect(last.data[0]?.slug).toBe("artigo-61");
    expect(last.data[4]?.slug).toBe("artigo-65");
    expect(last.pagination).toEqual({
      page: 6,
      limit: 12,
      total: 65,
      totalPages: 6,
      hasNext: false,
      hasPrevious: true,
    });
  });

  it("retorna lista vazia para páginas inexistentes sem duplicar a última página", () => {
    const items = makeItems(27);

    const beyondLast = paginateArray(items, 4, DEFAULT_PAGE_SIZE);
    expect(beyondLast.data).toEqual([]);
    expect(beyondLast.pagination.total).toBe(27);
    expect(beyondLast.pagination.totalPages).toBe(3);
    expect(beyondLast.pagination.hasNext).toBe(false);
    expect(beyondLast.pagination.hasPrevious).toBe(false);
    expect(isPageOutOfRange(4, beyondLast.pagination.totalPages)).toBe(true);

    const zeroPage = paginateArray(items, 0, DEFAULT_PAGE_SIZE);
    expect(zeroPage.data).toEqual([]);
    expect(isPageOutOfRange(0, zeroPage.pagination.totalPages)).toBe(true);

    const negativePage = paginateArray(items, -2, DEFAULT_PAGE_SIZE);
    expect(negativePage.data).toEqual([]);
    expect(isPageOutOfRange(-2, negativePage.pagination.totalPages)).toBe(true);
  });

  it("trata lista vazia corretamente na página 1 e como inexistente na página 2", () => {
    const empty = paginateArray([], 1, DEFAULT_PAGE_SIZE);
    expect(empty.data).toEqual([]);
    expect(empty.pagination.totalPages).toBe(1);
    expect(isPageOutOfRange(1, empty.pagination.totalPages)).toBe(false);
    expect(isPageOutOfRange(2, empty.pagination.totalPages)).toBe(true);
  });
});

describe("parsePageParam, parseArticlesSearch e preservação de filtros", () => {
  it("valida números de página válidos e sinaliza páginas inválidas", () => {
    expect(parsePageParam(undefined)).toEqual({ page: 1, isValid: true, hasExplicitParam: false });
    expect(parsePageParam("2")).toEqual({ page: 2, isValid: true, hasExplicitParam: true });
    expect(parsePageParam(3)).toEqual({ page: 3, isValid: true, hasExplicitParam: true });
    expect(parsePageParam("0")).toEqual({ page: 0, isValid: false, hasExplicitParam: true });
    expect(parsePageParam("-1")).toEqual({ page: 0, isValid: false, hasExplicitParam: true });
    expect(parsePageParam("abc")).toEqual({ page: 0, isValid: false, hasExplicitParam: true });
    expect(parsePageParam("1.5")).toEqual({ page: 0, isValid: false, hasExplicitParam: true });
  });

  it("parseia search params preservando filtros e normalizando página 1", () => {
    expect(parseArticlesSearch({ pagina: "1", busca: "  torno  " })).toEqual({
      busca: "torno",
    });
    expect(parseArticlesSearch({ pagina: "2", busca: "torno", categoria: "usinagem" })).toEqual({
      pagina: 2,
      busca: "torno",
      categoria: "usinagem",
    });
    expect(parseArticlesSearch({ pagina: "abc" })).toEqual({ pagina: 0 });
    expect(getRequestedPage(parseArticlesSearch({}))).toBe(1);
    expect(getRequestedPage(parseArticlesSearch({ pagina: "abc" }))).toBe(0);
  });

  it("gera URLs limpas e preserva filtros ativos entre páginas", () => {
    expect(buildPaginatedHref("/artigos", 1)).toBe("/artigos");
    expect(buildPaginatedHref("/artigos", 2)).toBe("/artigos?pagina=2");
    expect(buildPaginatedHref("/artigos", 3)).toBe("/artigos?pagina=3");
    expect(buildPaginatedHref("/artigos", 1, { busca: "rolamento" })).toBe(
      "/artigos?busca=rolamento",
    );
    expect(
      buildPaginatedHref("/artigos", 2, { busca: "rolamento", categoria: "manutencao" }),
    ).toBe("/artigos?busca=rolamento&categoria=manutencao&pagina=2");
  });
});

describe("getPaginationItems e getPaginationRange", () => {
  it("exibe todas as páginas quando totalPages <= 7 e reticências em listas longas", () => {
    expect(getPaginationItems(1, 3)).toEqual([1, 2, 3]);
    expect(getPaginationItems(3, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(getPaginationItems(1, 10)).toEqual([1, 2, "ellipsis", 10]);
    expect(getPaginationItems(5, 10)).toEqual([1, "ellipsis", 4, 5, 6, "ellipsis", 10]);
    expect(getPaginationItems(10, 10)).toEqual([1, "ellipsis", 9, 10]);
  });

  it("calcula corretamente o intervalo exibido em cada página", () => {
    expect(getPaginationRange(1, 12, 27)).toEqual({ start: 1, end: 12 });
    expect(getPaginationRange(2, 12, 27)).toEqual({ start: 13, end: 24 });
    expect(getPaginationRange(3, 12, 27)).toEqual({ start: 25, end: 27 });
    expect(getPaginationRange(6, 12, 65)).toEqual({ start: 61, end: 65 });
    expect(getPaginationRange(4, 12, 27)).toEqual({ start: 0, end: 0 });
  });
});

describe("buildPaginatedHubHead — metadados e canonical", () => {
  const basePagination = {
    page: 1,
    limit: 12,
    total: 27,
    totalPages: 3,
    hasNext: true,
    hasPrevious: false,
  };

  it("gera canonical base e rel=next na página 1", () => {
    const head = buildPaginatedHubHead({
      route: routes.articlesHub,
      baseDescription: "Artigos técnicos.",
      requestedPage: 1,
      pagination: basePagination,
    });

    expect(head.links).toEqual([
      { rel: "canonical", href: "https://mecanica.tec.br/artigos" },
      { rel: "next", href: "https://mecanica.tec.br/artigos?pagina=2" },
    ]);
    expect(head.meta.find((m) => m.name === "robots")?.content).toBe("index, follow");
    expect(head.meta.find((m) => m.title)?.title).toBe("Artigos — Mecânica Tec");
  });

  it("gera canonical auto-referente, prev e next em página intermediária", () => {
    const head = buildPaginatedHubHead({
      route: routes.articlesHub,
      baseDescription: "Artigos técnicos.",
      requestedPage: 2,
      pagination: { ...basePagination, page: 2, hasNext: true, hasPrevious: true },
    });

    expect(head.links).toEqual([
      { rel: "canonical", href: "https://mecanica.tec.br/artigos?pagina=2" },
      { rel: "prev", href: "https://mecanica.tec.br/artigos" },
      { rel: "next", href: "https://mecanica.tec.br/artigos?pagina=3" },
    ]);
    expect(head.meta.find((m) => m.title)?.title).toBe("Artigos · Página 2 — Mecânica Tec");
    expect(head.meta.find((m) => m.name === "description")?.content).toContain("Página 2 de 3");
    expect(head.meta.find((m) => m.property === "og:url")?.content).toBe(
      "https://mecanica.tec.br/artigos?pagina=2",
    );
  });

  it("gera canonical auto-referente e apenas rel=prev na última página", () => {
    const head = buildPaginatedHubHead({
      route: routes.articlesHub,
      baseDescription: "Artigos técnicos.",
      requestedPage: 3,
      pagination: { ...basePagination, page: 3, hasNext: false, hasPrevious: true },
    });

    expect(head.links).toEqual([
      { rel: "canonical", href: "https://mecanica.tec.br/artigos?pagina=3" },
      { rel: "prev", href: "https://mecanica.tec.br/artigos?pagina=2" },
    ]);
  });

  it("marca página filtrada como noindex e preserva filtros em prev/next", () => {
    const head = buildPaginatedHubHead({
      route: routes.articlesHub,
      baseDescription: "Artigos técnicos.",
      requestedPage: 2,
      pagination: { ...basePagination, page: 2, hasNext: true, hasPrevious: true },
      filters: { busca: "manutencao" },
    });

    expect(head.meta.find((m) => m.name === "robots")?.content).toBe("noindex, follow");
    expect(head.links).toEqual([
      { rel: "canonical", href: "https://mecanica.tec.br/artigos" },
      { rel: "prev", href: "https://mecanica.tec.br/artigos?busca=manutencao" },
      { rel: "next", href: "https://mecanica.tec.br/artigos?busca=manutencao&pagina=3" },
    ]);
  });

  it("marca página inexistente como noindex com canonical na base e sem prev/next", () => {
    const head = buildPaginatedHubHead({
      route: routes.articlesHub,
      baseDescription: "Artigos técnicos.",
      requestedPage: 99,
      pagination: basePagination,
    });

    expect(head.meta.find((m) => m.name === "robots")?.content).toBe("noindex, follow");
    expect(head.links).toEqual([
      { rel: "canonical", href: "https://mecanica.tec.br/artigos" },
    ]);
    expect(head.meta.find((m) => m.title)?.title).toContain("Página não encontrada");
  });
});
