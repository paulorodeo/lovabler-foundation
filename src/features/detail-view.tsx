/**
 * DetailView — feature genérica de página de detalhe.
 * Renderiza cabeçalho, imagem de capa (quando houver) e corpo editorial
 * (HTML sanitizado vindo do Blogger ou texto simples das fixtures).
 */

import { Container, Section } from "@/components/ui/layout-primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { formatDate } from "@/utils";
import type { MediaAsset } from "@/types";

interface Props {
  isLoading: boolean;
  entity:
    | {
        title: string;
        excerpt?: string;
        publishedAt?: string | null;
        body?: string;
        coverImage?: MediaAsset;
      }
    | null
    | undefined;
  overline?: string;
}

function isHtmlContent(value: string): boolean {
  return /<(p|h2|h3|ul|ol|table|article|section|div|blockquote)\b/i.test(value);
}

export function DetailView({ isLoading, entity, overline }: Props) {
  if (isLoading) {
    return (
      <Container size="md" className="py-12">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="mt-6 h-12 w-full" />
        <Skeleton className="mt-4 h-6 w-3/4" />
        <div className="mt-10 space-y-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </Container>
    );
  }
  if (!entity) {
    return (
      <Container size="md" className="py-16">
        <EmptyState
          title="Conteúdo não encontrado"
          description="Verifique o endereço ou explore outras seções da plataforma."
        />
      </Container>
    );
  }

  const body = entity.body ?? "Conteúdo em preparação.";

  return (
    <article>
      <PageHeader
        overline={overline}
        title={entity.title}
        description={entity.excerpt}
      />
      <Section>
        <Container size="md">
          {entity.publishedAt ? (
            <p className="type-caption">Publicado em {formatDate(entity.publishedAt)}</p>
          ) : null}
          {entity.coverImage?.url ? (
            <figure className="mt-6 overflow-hidden rounded-xl border border-border bg-muted">
              <img
                src={entity.coverImage.url}
                alt={entity.coverImage.alt || entity.title}
                width={entity.coverImage.width ?? 1200}
                height={entity.coverImage.height ?? 675}
                className="h-auto w-full object-cover"
                loading="eager"
              />
            </figure>
          ) : null}
          {isHtmlContent(body) ? (
            <div
              className="mt-8 space-y-4 type-body text-text-secondary [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-text-primary [&_h3]:mt-6 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-text-primary [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_table]:my-6 [&_table]:w-full [&_table]:border-collapse [&_table]:text-sm [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold [&_th]:text-text-primary [&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_blockquote]:border-l-4 [&_blockquote]:border-primary [&_blockquote]:pl-4 [&_blockquote]:italic"
              dangerouslySetInnerHTML={{ __html: body }}
            />
          ) : (
            <div className="mt-6 type-body text-text-secondary">{body}</div>
          )}
        </Container>
      </Section>
    </article>
  );
}
