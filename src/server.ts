import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

export type WorkerEnv = {
  DEPLOYMENT_ENV?: string;
  PUBLIC_SITE_URL?: string;
};

type NitroCloudflareRequest = Request & {
  runtime?: {
    cloudflare?: {
      env?: WorkerEnv;
    };
  };
};

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

export const STAGING_ROBOTS_HEADER = "noindex, nofollow, noarchive, noimageindex";
export const STAGING_ROBOTS_TXT = "User-agent: *\nDisallow: /\n";

function readDeploymentEnv(candidate: unknown): string | undefined {
  if (typeof candidate !== "object" || candidate === null) return undefined;
  const value = (candidate as WorkerEnv).DEPLOYMENT_ENV;
  return typeof value === "string" ? value : undefined;
}

export function resolveDeploymentEnv(request?: Request, env?: unknown): string | undefined {
  const fromParam = readDeploymentEnv(env);
  if (fromParam) return fromParam;

  const fromRequestRuntime = readDeploymentEnv(
    (request as NitroCloudflareRequest | undefined)?.runtime?.cloudflare?.env,
  );
  if (fromRequestRuntime) return fromRequestRuntime;

  const fromGlobal = readDeploymentEnv(
    (globalThis as { __env__?: WorkerEnv }).__env__,
  );
  if (fromGlobal) return fromGlobal;

  if (typeof process !== "undefined" && process.env) {
    const fromProcess = readDeploymentEnv(process.env);
    if (fromProcess) return fromProcess;
  }

  return undefined;
}

export function isStagingEnv(request?: Request, env?: unknown): boolean {
  return resolveDeploymentEnv(request, env) === "staging";
}

function applyStagingHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", STAGING_ROBOTS_HEADER);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env?: unknown, ctx?: unknown) {
    const staging = isStagingEnv(request, env);
    if (staging) {
      const { pathname } = new URL(request.url);
      if (pathname === "/robots.txt") {
        return new Response(STAGING_ROBOTS_TXT, {
          status: 200,
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "X-Robots-Tag": STAGING_ROBOTS_HEADER,
            "Cache-Control": "no-store",
          },
        });
      }
      if (pathname === "/sitemap.xml") {
        return new Response("Sitemap disabled in staging environment.\n", {
          status: 404,
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "X-Robots-Tag": STAGING_ROBOTS_HEADER,
            "Cache-Control": "no-store",
          },
        });
      }
    }

    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const normalized = await normalizeCatastrophicSsrResponse(response);
      return staging ? applyStagingHeaders(normalized) : normalized;
    } catch (error) {
      console.error(error);
      const fallback = new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
      return staging ? applyStagingHeaders(fallback) : fallback;
    }
  },
};
