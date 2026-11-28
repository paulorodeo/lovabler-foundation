import { createFileRoute } from "@tanstack/react-router";
import { createBloggerPlatformAdapter } from "@/adapters/blogger";
import { routes } from "@/config/routes.config";
import { DetailView } from "@/features/detail-view";
import { useArticle } from "@/hooks/use-content";
import { buildDetailHead } from "@/lib/route-head";
import { createRepositories } from "@/repositories";
import { createServices } from "@/services";

export const Route = createFileRoute("/artigos/$slug")({
  loader: async ({ params }) => {
    const services = createServices(createRepositories(createBloggerPlatformAdapter()));
    const response = await services.getArticle(params.slug);
    return { response };
  },
  head: ({ params, loaderData }) => {
    const article = loaderData?.response.data;
    if (!article) {
      return buildDetailHead(
        routes.articlesHub,
        params.slug,
        `Artigo · ${params.slug}`,
        "Artigo editorial da Mecânica Tec.",
        { noindex: true },
      );
    }
    return buildDetailHead(
      routes.articlesHub,
      params.slug,
      article.title,
      article.excerpt || "Artigo editorial da Mecânica Tec.",
      { image: article.coverImage?.url },
    );
  },
  component: ArticleDetail,
});

function ArticleDetail() {
  const { slug } = Route.useParams();
  const loaderData = Route.useLoaderData();
  const q = useArticle(slug, { initialData: loaderData.response });
  const entity = q.data?.data ?? loaderData.response.data ?? null;
  return <DetailView overline="Artigo" isLoading={q.isLoading && !entity} entity={entity} />;
}
