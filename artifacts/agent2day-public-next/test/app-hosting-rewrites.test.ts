import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { buildExternalRewrites, buildPreviewHeaders } from "../next.config";
import { isPublicIndexingEnabled } from "../src/proxy";

const API_ORIGIN = "https://api.example.test";

function sources(
  overrides: Record<string, string | undefined> = {},
): string[] {
  return buildExternalRewrites({
    APP_HOSTING_API_ORIGIN: API_ORIGIN,
    ...overrides,
  }).map((rewrite) => rewrite.source);
}

const PREVIEW_SOURCES = [
  "/api",
  "/api/:path*",
  "/admin",
  "/admin/:path*",
  "/assets",
  "/assets/:path*",
  "/sitemap.xml",
  "/news-sitemap.xml",
  "/llms.txt",
  "/ads.txt",
];

test("preview keeps external files but excludes robots.txt", () => {
  assert.deepEqual(
    sources({
      DEPLOYMENT_ENVIRONMENT: "preview",
      PUBLIC_WEB_INDEXING_ENABLED: "false",
    }),
    PREVIEW_SOURCES,
  );
});

test("production indexing disabled excludes robots.txt", () => {
  assert.deepEqual(
    sources({
      DEPLOYMENT_ENVIRONMENT: "production",
      PUBLIC_WEB_INDEXING_ENABLED: "false",
    }),
    PREVIEW_SOURCES,
  );
});

test("missing explicit indexing state excludes robots.txt", () => {
  assert.deepEqual(sources(), PREVIEW_SOURCES);
});

test("explicit production indexing keeps deterministic full rewrite order", () => {
  assert.deepEqual(sources({
    DEPLOYMENT_ENVIRONMENT: "production",
    PUBLIC_WEB_INDEXING_ENABLED: "true",
  }), [
    "/api",
    "/api/:path*",
    "/admin",
    "/admin/:path*",
    "/assets",
    "/assets/:path*",
    "/robots.txt",
    "/sitemap.xml",
    "/news-sitemap.xml",
    "/llms.txt",
    "/ads.txt",
  ]);
});

test("robots.txt targets the API origin only in explicitly indexable production", () => {
  const preview = buildExternalRewrites({
    APP_HOSTING_API_ORIGIN: API_ORIGIN,
    DEPLOYMENT_ENVIRONMENT: "preview",
    PUBLIC_WEB_INDEXING_ENABLED: "false",
  });
  assert.equal(preview.some((rewrite) => rewrite.source === "/robots.txt"), false);

  const production = buildExternalRewrites({
    APP_HOSTING_API_ORIGIN: API_ORIGIN,
    DEPLOYMENT_ENVIRONMENT: "production",
    PUBLIC_WEB_INDEXING_ENABLED: "true",
  });
  assert.deepEqual(
    production.find((rewrite) => rewrite.source === "/robots.txt"),
    {
      source: "/robots.txt",
      destination: `${API_ORIGIN}/robots.txt`,
    },
  );
});

test("exact, nested, and utility routes retain their path at the API origin", () => {
  const rewrites = buildExternalRewrites({
    APP_HOSTING_API_ORIGIN: API_ORIGIN,
    DEPLOYMENT_ENVIRONMENT: "production",
    PUBLIC_WEB_INDEXING_ENABLED: "true",
  });

  for (const rewrite of rewrites) {
    assert.equal(rewrite.destination, `${API_ORIGIN}${rewrite.source}`);
  }
});

test("Next-owned and internal framework paths are not externally rewritten", () => {
  const externallyOwned = sources({
    DEPLOYMENT_ENVIRONMENT: "preview",
    PUBLIC_WEB_INDEXING_ENABLED: "false",
  });
  for (const path of [
    "/",
    "/_next/:path*",
    "/article/:slug",
    "/deep-dive",
    "/deep-dive/:slug",
    "/health",
    "/robots.txt",
    "/missing-public-route",
    "/__firebase/:path*",
  ]) {
    assert.equal(externallyOwned.includes(path), false, path);
  }
});

test("rewrites are opt-in outside App Hosting", () => {
  assert.deepEqual(buildExternalRewrites({}), []);
});

test("rewrite origin rejects insecure or non-origin values", () => {
  for (const value of [
    "http://api.example.test",
    "https://user:password@api.example.test",
    "https://api.example.test/v1",
    "https://api.example.test?preview=true",
    "https://api.example.test#fragment",
  ]) {
    assert.throws(
      () => buildExternalRewrites({ APP_HOSTING_API_ORIGIN: value }),
      /must be an HTTPS origin/,
      value,
    );
  }
});

test("preview adds a route-wide noindex response header", () => {
  assert.deepEqual(
    buildPreviewHeaders({
      DEPLOYMENT_ENVIRONMENT: "preview",
      PUBLIC_WEB_INDEXING_ENABLED: "false",
    }),
    [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow, noarchive",
          },
        ],
      },
    ],
  );
});

test("route-wide noindex can only be removed by explicit production indexing", () => {
  assert.notDeepEqual(
    buildPreviewHeaders({
      DEPLOYMENT_ENVIRONMENT: "production",
      PUBLIC_WEB_INDEXING_ENABLED: "false",
    }),
    [],
  );
  assert.deepEqual(
    buildPreviewHeaders({
      DEPLOYMENT_ENVIRONMENT: "production",
      PUBLIC_WEB_INDEXING_ENABLED: "true",
    }),
    [],
  );
});

test("Proxy keeps rewritten responses noindex unless production indexing is explicit", () => {
  assert.equal(
    isPublicIndexingEnabled({
      DEPLOYMENT_ENVIRONMENT: "preview",
      PUBLIC_WEB_INDEXING_ENABLED: "false",
    }),
    false,
  );
  assert.equal(
    isPublicIndexingEnabled({
      DEPLOYMENT_ENVIRONMENT: "production",
      PUBLIC_WEB_INDEXING_ENABLED: "false",
    }),
    false,
  );
  assert.equal(
    isPublicIndexingEnabled({
      DEPLOYMENT_ENVIRONMENT: "production",
      PUBLIC_WEB_INDEXING_ENABLED: "true",
    }),
    true,
  );
});

test("App Hosting app root has a reproducible lock for shared workspace packages", () => {
  const packageJson = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  const packageLock = JSON.parse(
    readFileSync(new URL("../package-lock.json", import.meta.url), "utf8"),
  );

  assert.equal(
    packageJson.dependencies["@workspace/article-presentation"],
    "file:../../lib/article-presentation",
  );
  assert.equal(
    packageJson.dependencies["@workspace/api-zod"],
    "file:../../lib/api-zod",
  );
  assert.deepEqual(packageLock.packages[""].dependencies, packageJson.dependencies);
  assert.equal(
    packageLock.packages["node_modules/@workspace/article-presentation"].resolved,
    "../../lib/article-presentation",
  );
  assert.equal(
    packageLock.packages["node_modules/@workspace/api-zod"].resolved,
    "../../lib/api-zod",
  );
});
