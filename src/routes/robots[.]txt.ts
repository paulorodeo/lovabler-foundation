/**
 * robots.txt — rota dinâmica para respeitar isolamento de staging (Disallow: /)
 * enquanto preserva exatamente as diretivas de produção fora de staging.
 */
import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { siteConfig } from "@/config/site.config";
import { isStagingEnv, STAGING_ROBOTS_HEADER, STAGING_ROBOTS_TXT } from "@/server";

const PRODUCTION_ROBOTS_TXT = [
  "User-agent: *",
  "Allow: /",
  "Disallow: /area-do-aluno",
  "Disallow: /login",
  "Disallow: /matricula",
  "Disallow: /pagamento",
  "Disallow: /certificados",
  "Disallow: /busca",
  `Sitemap: ${siteConfig.url}/sitemap.xml`,
  "",
].join("\n");

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (isStagingEnv(request)) {
          return new Response(STAGING_ROBOTS_TXT, {
            status: 200,
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "X-Robots-Tag": STAGING_ROBOTS_HEADER,
              "Cache-Control": "no-store",
            },
          });
        }

        return new Response(PRODUCTION_ROBOTS_TXT, {
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
