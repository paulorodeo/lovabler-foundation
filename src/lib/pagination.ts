/**
 * Helpers puros de paginação para hubs editoriais.
 * Responsabilidades:
 * - Parse seguro do parâmetro `?pagina=` e filtros de URL
 * - Construção de URLs compartilháveis preservando filtros ativos
 * - Cálculo de janela de páginas numeradas com reticências
 * - Geração de metadados SEO (title, description, canonical, prev/next, robots)
 */

import { buildRouteHead, type HeadDescriptor } from "@/components/seo/head";
import { isIndexableRoute } from "@/config/content.config";
import type { RouteDefinition } from "@/config/routes.config";
import { siteConfig } from "@/config/site.config";
import type { Pagination } from "@/types";

export const DEFAULT_PAGE_SIZE = 12;

export interface ArticlesSearchParams {
  pagina?: number;
  busca?: string;
  categoria?: string;
}

export interface ParsedPageParam {
  page: number;
  isValid: boolean;
  hasExplicitParam: boolean;
}

export type PaginationToken = number | "ellipsis";

export function parsePageParam(raw: unknown): ParsedPageParam {
  if (raw === undefined || raw === null || raw === "") {
    return { page: 1, isValid: true, hasExplicitParam: false };
  }

  if (typeof raw === "number") {
    if (Number.isInteger(raw) && raw >= 1) {
      return { page: raw, isValid: true, hasExplicitParam: true };
    }
    return { page: 0, isValid: false, hasExplicitParam: true };
  }

  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) {
      return { page: 1, isValid: true, hasExplicitParam: false };
    }
    if (/^[1-9]\d*$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isSafeInteger(parsed) && parsed >= 1) {
        return { page: parsed, isValid: true, hasExplicitParam: true };
      }
    }
    return { page: 0, isValid: false, hasExplicitParam: true };
  }

  return { page: 0, isValid: false, hasExplicitParam: true };
}

export function parseArticlesSearch(search: Record<string, unknown>): ArticlesSearchParams {
  const parsedPage = parsePageParam(search.pagina);
  const busca =
    typeof search.busca === "string" && search.busca.trim().length > 0
      ? search.busca.trim()
      : undefined;
  const categoria =
    typeof search.categoria === "string" && search.categoria.trim().length > 0
      ? search.categoria.trim()
      : undefined;

  const result: ArticlesSearchParams = {};

  if (!parsedPage.isValid) {
    result.pagina = 0;
  } else if (parsedPage.page > 1) {
    result.pagina = parsedPage.page;
  }

  if (busca) result.busca = busca;
  if (categoria) result.categoria = categoria;

  return result;
}

export function getRequestedPage(search: ArticlesSearchParams): number {
  return search.pagina === undefined ? 1 : search.pagina;
}

export function isPageOutOfRange(requestedPage: number, totalPages: number): boolean {
  const safeTotalPages = Math.max(1, totalPages);
  return !Number.isInteger(requestedPage) || requestedPage < 1 || requestedPage > safeTotalPages;
}

export function buildPaginatedHref(
  basePath: string,
  page: number,
  filters?: Record<string, string | undefined | null>,
): string {
  const params = new URLSearchParams();

  if (filters) {
    for (const [key, rawValue] of Object.entries(filters)) {
      if (key === "pagina") continue;
      const value = rawValue?.trim();
      if (value) {
        params.set(key, value);
      }
    }
  }

  if (Number.isInteger(page) && page > 1) {
    params.set("pagina", String(page));
  }

  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function getPaginationItems(
  currentPage: number,
  totalPages: number,
  siblingCount = 1,
): PaginationToken[] {
  const safeTotal = Math.max(1, Math.floor(totalPages));
  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, index) => index + 1);
  }

  const clampedCurrent = Math.min(Math.max(1, Math.floor(currentPage)), safeTotal);
  const leftSibling = Math.max(clampedCurrent - siblingCount, 2);
  const rightSibling = Math.min(clampedCurrent + siblingCount, safeTotal - 1);

  const tokens: PaginationToken[] = [1];

  if (leftSibling > 2) {
    if (leftSibling === 3) {
      tokens.push(2);
    } else {
      tokens.push("ellipsis");
    }
  }

  for (let page = leftSibling; page <= rightSibling; page++) {
    tokens.push(page);
  }

  if (rightSibling < safeTotal - 1) {
    if (rightSibling === safeTotal - 2) {
      tokens.push(safeTotal - 1);
    } else {
      tokens.push("ellipsis");
    }
  }

  tokens.push(safeTotal);
  return tokens;
}

export function getPaginationRange(
  page: number,
  limit: number,
  total: number,
): { start: number; end: number } {
  if (total <= 0 || page < 1 || limit < 1) {
    return { start: 0, end: 0 };
  }
  const start = (page - 1) * limit + 1;
  if (start > total) {
    return { start: 0, end: 0 };
  }
  const end = Math.min(page * limit, total);
  return { start, end };
}

export interface PaginatedHubHeadOptions {
  route: RouteDefinition;
  baseTitle?: string;
  baseDescription: string;
  requestedPage: number;
  pagination?: Pagination;
  filters?: Record<string, string | undefined>;
  siteUrl?: string;
}

export function buildPaginatedHubHead({
  route,
  baseTitle = route.label,
  baseDescription,
  requestedPage,
  pagination,
  filters,
  siteUrl = siteConfig.url,
}: PaginatedHubHeadOptions): HeadDescriptor {
  const totalPages = pagination?.totalPages ?? 1;
  const outOfRange = isPageOutOfRange(requestedPage, totalPages);
  const activeFilters: Record<string, string> = {};

  if (filters) {
    for (const [key, value] of Object.entries(filters)) {
      if (key === "pagina") continue;
      const trimmed = value?.trim();
      if (trimmed) activeFilters[key] = trimmed;
    }
  }

  const hasFilters = Object.keys(activeFilters).length > 0;

  if (outOfRange) {
    return buildRouteHead({
      title: `Página não encontrada · ${baseTitle}`,
      description: `A página solicitada não existe em ${baseTitle}. Volte para a primeira página para conferir os conteúdos disponíveis.`,
      path: route.path,
      noindex: true,
    });
  }

  const titleParts = [baseTitle];
  if (activeFilters.busca) {
    titleParts.push(`Busca: "${activeFilters.busca}"`);
  }
  if (activeFilters.categoria) {
    titleParts.push(`Categoria: ${activeFilters.categoria}`);
  }
  if (requestedPage > 1) {
    titleParts.push(`Página ${requestedPage}`);
  }

  const description =
    requestedPage > 1
      ? `${baseDescription} Página ${requestedPage} de ${totalPages}.`
      : baseDescription;

  const canonicalPath = hasFilters
    ? route.path
    : buildPaginatedHref(route.path, requestedPage);

  const extraLinks: Array<Record<string, string>> = [];
  if (requestedPage > 1) {
    const prevPath = buildPaginatedHref(
      route.path,
      requestedPage - 1,
      hasFilters ? activeFilters : undefined,
    );
    extraLinks.push({ rel: "prev", href: new URL(prevPath, siteUrl).toString() });
  }
  if (requestedPage < totalPages) {
    const nextPath = buildPaginatedHref(
      route.path,
      requestedPage + 1,
      hasFilters ? activeFilters : undefined,
    );
    extraLinks.push({ rel: "next", href: new URL(nextPath, siteUrl).toString() });
  }

  return buildRouteHead({
    title: titleParts.join(" · "),
    description,
    path: canonicalPath,
    noindex: !isIndexableRoute(route) || hasFilters,
    extraLinks,
  });
}
