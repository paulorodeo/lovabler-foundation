/**
 * HubPage — página oficial de listagem (hub) de uma entidade.
 * Une PageHeader + ContentGrid + navegação paginada opcional.
 */
import type { MouseEvent, ReactNode } from "react";
import { Container, Section } from "@/components/ui/layout-primitives";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { PaginationNav } from "@/components/ui/pagination-nav";
import type { Pagination } from "@/types";
import { ContentGrid, type ContentGridItem } from "./content-grid";

export interface OutOfRangePageInfo {
  requestedPage: number;
  totalPages: number;
  firstPageHref: string;
  lastPageHref?: string;
}

interface Props {
  overline: string;
  title: string;
  description: string;
  hrefPrefix: string;
  isLoading: boolean;
  isError: boolean;
  items: ContentGridItem[] | undefined;
  headerExtra?: ReactNode;
  pagination?: Pagination;
  buildPageHref?: (page: number) => string;
  onPageSelect?: (page: number, event: MouseEvent<HTMLAnchorElement>) => void;
  itemLabelPlural?: string;
  outOfRangePage?: OutOfRangePageInfo;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function HubPage({
  overline,
  title,
  description,
  hrefPrefix,
  isLoading,
  isError,
  items,
  headerExtra,
  pagination,
  buildPageHref,
  onPageSelect,
  itemLabelPlural,
  outOfRangePage,
  emptyTitle,
  emptyDescription,
}: Props) {
  return (
    <>
      <PageHeader overline={overline} title={title} description={description} />
      <Section>
        <Container size="xl">
          {headerExtra ? <div className="mb-8">{headerExtra}</div> : null}

          {!isLoading && !isError && outOfRangePage ? (
            <EmptyState
              title="Página não encontrada"
              description={
                outOfRangePage.requestedPage < 1
                  ? `O número de página informado não é válido. Há ${outOfRangePage.totalPages} ${outOfRangePage.totalPages === 1 ? "página disponível" : "páginas disponíveis"}.`
                  : `A página ${outOfRangePage.requestedPage} não existe. Esta listagem possui ${outOfRangePage.totalPages} ${outOfRangePage.totalPages === 1 ? "página disponível" : "páginas disponíveis"}.`
              }
              action={
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <a
                    href={outOfRangePage.firstPageHref}
                    onClick={(event) => {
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
                      onPageSelect(1, event);
                    }}
                    className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
                  >
                    Voltar para a página 1
                  </a>
                  {outOfRangePage.lastPageHref && outOfRangePage.totalPages > 1 ? (
                    <a
                      href={outOfRangePage.lastPageHref}
                      onClick={(event) => {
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
                        onPageSelect(outOfRangePage.totalPages, event);
                      }}
                      className="inline-flex h-10 items-center rounded-md border border-border px-4 text-sm font-medium text-text-primary hover:bg-muted"
                    >
                      Ir para a última página ({outOfRangePage.totalPages})
                    </a>
                  ) : null}
                </div>
              }
            />
          ) : (
            <>
              <ContentGrid
                items={items}
                isLoading={isLoading}
                isError={isError}
                hrefPrefix={hrefPrefix}
                emptyTitle={emptyTitle}
                emptyDescription={emptyDescription}
              />
              {!isLoading && !isError && pagination && buildPageHref ? (
                <PaginationNav
                  pagination={pagination}
                  buildHref={buildPageHref}
                  onPageSelect={onPageSelect}
                  itemLabelPlural={itemLabelPlural}
                />
              ) : null}
            </>
          )}
        </Container>
      </Section>
    </>
  );
}
