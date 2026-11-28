import { useEffect, useState, type FormEvent, type MouseEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { createBloggerPlatformAdapter } from "@/adapters/blogger";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { routes } from "@/config/routes.config";
import { HubPage } from "@/features/hub-page";
import { useArticles } from "@/hooks/use-content";
import {
  buildPaginatedHref,
  buildPaginatedHubHead,
  DEFAULT_PAGE_SIZE,
  getRequestedPage,
  isPageOutOfRange,
  parseArticlesSearch,
  type ArticlesSearchParams,
} from "@/lib/pagination";
import { createRepositories } from "@/repositories";
import { createServices } from "@/services";
import type { ListQuery } from "@/types";

const ARTICLES_BASE_DESCRIPTION =
  "Artigos editoriais sobre educação, carreira e mercado de trabalho na área de mecânica.";

export const Route = createFileRoute("/artigos/")({
  validateSearch: (search: Record<string, unknown>): ArticlesSearchParams =>
    parseArticlesSearch(search),
  loaderDeps: ({ search }) => ({
    pagina: search.pagina,
    busca: search.busca,
    categoria: search.categoria,
  }),
  loader: async ({ deps }) => {
    const requestedPage = getRequestedPage(deps);
    const query: ListQuery = {
      page: requestedPage,
      limit: DEFAULT_PAGE_SIZE,
      ...(deps.busca ? { search: deps.busca } : {}),
      ...(deps.categoria ? { category: deps.categoria } : {}),
    };
    const services = createServices(createRepositories(createBloggerPlatformAdapter()));
    const response = await services.listArticles(query);
    return {
      response,
      requestedPage,
      filters: {
        busca: deps.busca,
        categoria: deps.categoria,
      },
    };
  },
  head: ({ loaderData }) =>
    buildPaginatedHubHead({
      route: routes.articlesHub,
      baseTitle: routes.articlesHub.label,
      baseDescription: ARTICLES_BASE_DESCRIPTION,
      requestedPage: loaderData?.requestedPage ?? 1,
      pagination: loaderData?.response.meta?.pagination,
      filters: loaderData?.filters,
    }),
  component: ArticlesHub,
});

function ArticlesHub() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const loaderData = Route.useLoaderData();

  const requestedPage = getRequestedPage(search);
  const [searchInput, setSearchInput] = useState(search.busca ?? "");

  useEffect(() => {
    setSearchInput(search.busca ?? "");
  }, [search.busca]);

  const query: ListQuery = {
    page: requestedPage,
    limit: DEFAULT_PAGE_SIZE,
    ...(search.busca ? { search: search.busca } : {}),
    ...(search.categoria ? { category: search.categoria } : {}),
  };

  const q = useArticles(query, { initialData: loaderData.response });
  const response = q.data ?? loaderData.response;
  const pagination = response?.meta?.pagination;
  const totalPages = pagination?.totalPages ?? 1;
  const outOfRange = isPageOutOfRange(requestedPage, totalPages);

  const activeFilters = {
    busca: search.busca,
    categoria: search.categoria,
  };
  const hasFilters = Boolean(search.busca || search.categoria);

  const buildPageHref = (page: number) =>
    buildPaginatedHref(routes.articlesHub.path, page, activeFilters);

  const handlePageSelect = (page: number, event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const nextSearch: ArticlesSearchParams = {
      ...(search.busca ? { busca: search.busca } : {}),
      ...(search.categoria ? { categoria: search.categoria } : {}),
      ...(page > 1 ? { pagina: page } : {}),
    };
    void navigate({ search: nextSearch });
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleFilterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchInput.trim();
    const nextSearch: ArticlesSearchParams = {
      ...(trimmed ? { busca: trimmed } : {}),
      ...(search.categoria ? { categoria: search.categoria } : {}),
    };
    void navigate({ search: nextSearch });
  };

  const handleClearFilters = () => {
    setSearchInput("");
    void navigate({ search: {} });
  };

  const filterBar = (
    <form
      method="get"
      action={routes.articlesHub.path}
      onSubmit={handleFilterSubmit}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      role="search"
      aria-label="Filtrar artigos"
    >
      <div className="flex w-full max-w-md items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-secondary"
            aria-hidden
          />
          <Input
            type="search"
            name="busca"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Filtrar artigos por assunto..."
            aria-label="Filtrar artigos por assunto"
            className="pl-9"
          />
          {search.categoria ? (
            <input type="hidden" name="categoria" value={search.categoria} />
          ) : null}
        </div>
        <Button type="submit" size="sm">
          Filtrar
        </Button>
        {hasFilters ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClearFilters}
            aria-label="Limpar filtros"
          >
            <X className="h-4 w-4" aria-hidden />
            <span className="ml-1">Limpar</span>
          </Button>
        ) : null}
      </div>

      {pagination && !outOfRange && pagination.total > 0 ? (
        <p className="type-caption text-text-secondary">
          {pagination.total} {pagination.total === 1 ? "artigo encontrado" : "artigos publicados"}
          {pagination.totalPages > 1
            ? ` · Página ${pagination.page} de ${pagination.totalPages}`
            : ""}
        </p>
      ) : null}
    </form>
  );

  return (
    <HubPage
      overline="Editorial"
      title="Artigos"
      description="Análises, tendências e orientação profissional produzidas pela Mecânica Tec."
      hrefPrefix={routes.articlesHub.path}
      isLoading={q.isLoading && !response}
      isError={q.isError && !response}
      headerExtra={filterBar}
      items={response?.data.map((a) => ({
        slug: a.slug,
        title: a.title,
        excerpt: a.excerpt,
        badge: `${a.readingTime} min`,
        image: a.coverImage ? { url: a.coverImage.url, alt: a.coverImage.alt } : undefined,
      }))}
      pagination={pagination}
      buildPageHref={buildPageHref}
      onPageSelect={handlePageSelect}
      itemLabelPlural="artigos"
      outOfRangePage={
        outOfRange
          ? {
              requestedPage,
              totalPages,
              firstPageHref: buildPageHref(1),
              lastPageHref: totalPages > 1 ? buildPageHref(totalPages) : undefined,
            }
          : undefined
      }
      emptyTitle={hasFilters ? "Nenhum artigo encontrado para o filtro aplicado" : undefined}
      emptyDescription={
        hasFilters
          ? "Tente outro termo de busca ou limpe os filtros para ver todos os artigos."
          : undefined
      }
    />
  );
}
