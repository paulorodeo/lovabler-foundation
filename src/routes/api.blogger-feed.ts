import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { fetchBloggerPostsFromOrigin, getBloggerOrigin } from "@/lib/blogger-feed";

export const Route = createFileRoute("/api/blogger-feed")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const items = await fetchBloggerPostsFromOrigin(getBloggerOrigin());
          return new Response(JSON.stringify({ items }), {
            status: 200,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "public, max-age=300",
            },
          });
        } catch (err) {
          return new Response(
            JSON.stringify({
              items: [],
              error: err instanceof Error ? err.message : "Erro ao carregar feed do Blogger",
            }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store",
              },
            }
          );
        }
      },
    },
  },
});
