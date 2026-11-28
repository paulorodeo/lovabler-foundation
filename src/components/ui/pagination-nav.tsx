/**
 * PaginationNav — navegação acessível com Anterior, Próxima e páginas numeradas.
 * Usa links reais `<a href>` para URLs compartilháveis, SSR e indexabilidade,
 * com suporte opcional a navegação SPA via `onPageSelect`.
 */

import type { MouseEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { getPaginationItems, getPaginationRange } from "@/lib/pagination";
import type { Pagination } from "@/types";

export interface PaginationNavProps {
  pagination: Pagination;
  buildHref: (page: number) => string;
  onPageSelect?: (page: number, event: MouseEvent<HTMLAnchorElement>) => void;
  itemLabelPlural?: string;
}

const controlBaseClasses =
  "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

function handleAnchorClick(
  page: number,
  onPageSelect: PaginationNavProps["onPageSelect"],
  event: MouseEvent<HTMLAnchorElement>,
) {
  if (!onPageSelect) return;
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  onPageSelect(page, event);
}

export function PaginationNav({
  pagination,
  buildHref,
  onPageSelect,
  itemLabelPlural = "itens",
}: PaginationNavProps) {
  if (pagination.total <= 0) {
    return null;
  }

  const { start, end } = getPaginationRange(
    pagination.page,
    pagination.limit,
    pagination.total,
  );
  const tokens = getPaginationItems(pagination.page, pagination.totalPages);

  return (
    <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 sm:flex-row">
      <p className="type-caption text-text-secondary">
        Mostrando {start}–{end} de {pagination.total} {itemLabelPlural}
        {pagination.totalPages > 1
          ? ` · Página ${pagination.page} de ${pagination.totalPages}`
          : ""}
      </p>

      {pagination.totalPages > 1 ? (
        <nav aria-label="Paginação">
          <ul className="flex flex-wrap items-center justify-center gap-1.5">
            <li>
              {pagination.hasPrevious ? (
                <a
                  href={buildHref(pagination.page - 1)}
                  rel="prev"
                  aria-label="Página anterior"
                  onClick={(event) =>
                    handleAnchorClick(pagination.page - 1, onPageSelect, event)
                  }
                  className={cn(
                    controlBaseClasses,
                    "border border-border bg-transparent text-text-primary hover:bg-muted",
                  )}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                  <span>Anterior</span>
                </a>
              ) : (
                <span
                  aria-disabled="true"
                  className={cn(
                    controlBaseClasses,
                    "cursor-not-allowed border border-border text-text-secondary opacity-50",
                  )}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                  <span>Anterior</span>
                </span>
              )}
            </li>

            {tokens.map((token, index) => {
              if (token === "ellipsis") {
                return (
                  <li key={`ellipsis-${index}`} aria-hidden="true">
                    <span className="inline-flex h-10 min-w-8 items-center justify-center text-sm text-text-secondary">
                      …
                    </span>
                  </li>
                );
              }

              const isCurrent = token === pagination.page;
              return (
                <li key={token}>
                  <a
                    href={buildHref(token)}
                    aria-current={isCurrent ? "page" : undefined}
                    aria-label={
                      isCurrent ? `Página ${token} (atual)` : `Ir para a página ${token}`
                    }
                    onClick={(event) => handleAnchorClick(token, onPageSelect, event)}
                    className={cn(
                      controlBaseClasses,
                      isCurrent
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-transparent text-text-primary hover:bg-muted",
                    )}
                  >
                    {token}
                  </a>
                </li>
              );
            })}

            <li>
              {pagination.hasNext ? (
                <a
                  href={buildHref(pagination.page + 1)}
                  rel="next"
                  aria-label="Próxima página"
                  onClick={(event) =>
                    handleAnchorClick(pagination.page + 1, onPageSelect, event)
                  }
                  className={cn(
                    controlBaseClasses,
                    "border border-border bg-transparent text-text-primary hover:bg-muted",
                  )}
                >
                  <span>Próxima</span>
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </a>
              ) : (
                <span
                  aria-disabled="true"
                  className={cn(
                    controlBaseClasses,
                    "cursor-not-allowed border border-border text-text-secondary opacity-50",
                  )}
                >
                  <span>Próxima</span>
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </span>
              )}
            </li>
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
