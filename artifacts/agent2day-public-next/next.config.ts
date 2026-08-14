import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));

type ExternalRewrite = Readonly<{
  source: string;
  destination: string;
}>;

type RewriteEnvironment = Readonly<Record<string, string | undefined>>;

const PREVIEW_ROBOTS_HEADER = "noindex, nofollow, noarchive";

const EXTERNAL_REWRITE_PATHS = [
  "/api",
  "/admin",
  "/assets",
] as const;

const EXTERNAL_REWRITE_FILES = [
  "/sitemap.xml",
  "/news-sitemap.xml",
  "/llms.txt",
  "/ads.txt",
] as const;

function shouldExternallyRewriteRobots(env: RewriteEnvironment): boolean {
  return (
    env.DEPLOYMENT_ENVIRONMENT === "production" &&
    env.PUBLIC_WEB_INDEXING_ENABLED === "true"
  );
}

function externalRewriteOrigin(env: RewriteEnvironment): string | null {
  const value = env.APP_HOSTING_API_ORIGIN?.trim();
  if (!value) return null;

  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "APP_HOSTING_API_ORIGIN must be an HTTPS origin without credentials, path, query, or fragment",
    );
  }
  return url.origin;
}

export function buildExternalRewrites(
  env: RewriteEnvironment = process.env,
): ExternalRewrite[] {
  const origin = externalRewriteOrigin(env);
  if (!origin) return [];

  return [
    ...EXTERNAL_REWRITE_PATHS.flatMap((path) => [
      { source: path, destination: `${origin}${path}` },
      {
        source: `${path}/:path*`,
        destination: `${origin}${path}/:path*`,
      },
    ]),
    ...(shouldExternallyRewriteRobots(env)
      ? [{ source: "/robots.txt", destination: `${origin}/robots.txt` }]
      : []),
    ...EXTERNAL_REWRITE_FILES.map((path) => ({
      source: path,
      destination: `${origin}${path}`,
    })),
  ];
}

export function buildPreviewHeaders(
  env: RewriteEnvironment = process.env,
): NonNullable<Awaited<ReturnType<NonNullable<NextConfig["headers"]>>>> {
  const indexingEnabled =
    env.DEPLOYMENT_ENVIRONMENT === "production" &&
    env.PUBLIC_WEB_INDEXING_ENABLED === "true";
  if (indexingEnabled) return [];

  return [
    {
      source: "/:path*",
      headers: [
        {
          key: "X-Robots-Tag",
          value: PREVIEW_ROBOTS_HEADER,
        },
      ],
    },
  ];
}

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: repositoryRoot,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  reactStrictMode: true,
  async headers() {
    return buildPreviewHeaders();
  },
  async redirects() {
    return [
      {
        source: "/article/:slug/",
        destination: "/article/:slug",
        permanent: true,
      },
      { source: "/deep-dive/", destination: "/deep-dive", permanent: true },
      {
        source: "/deep-dive/:slug/",
        destination: "/deep-dive/:slug",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: buildExternalRewrites(),
      afterFiles: [],
      fallback: [],
    };
  },
  transpilePackages: ["@workspace/article-presentation", "@workspace/api-zod"],
  turbopack: {
    root: repositoryRoot,
  },
};

export default nextConfig;
