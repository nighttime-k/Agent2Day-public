/**
 * Dev-only fixture provider — seeds TanStack Query cache with fixture data
 * so the Homepage renders a happy-path view without a live API.
 *
 * Activated by VITE_FIXTURE_MODE=true in .env or command line.
 * Tree-shaken out of production builds (guarded by import.meta.env check).
 *
 * Does NOT touch production runtime, API calls, or database.
 */

import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  FIXTURE_ARTICLES,
  FIXTURE_CATEGORIES,
  FIXTURE_AFFILIATES,
  FIXTURE_ADS,
} from "./fixtureData";

/**
 * Whether fixture mode is active. Checked at module scope so it can be
 * used for conditional imports / tree shaking.
 */
export const isFixtureMode =
  import.meta.env.DEV &&
  (import.meta.env.VITE_FIXTURE_MODE === "true" ||
    import.meta.env.VITE_FIXTURE_MODE === "1");

// ── Query cache seeder ──────────────────────────────────────────────

function FixtureCacheSeeder({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    if (seeded) return;

    // Seed articles list — mimics paginated API shape
    queryClient.setQueryData(
      ["articles", { status: "published", categoryId: null, search: undefined, tag: undefined, limit: 50, page: 1 }],
      {
        articles: FIXTURE_ARTICLES,
        total: FIXTURE_ARTICLES.length,
        page: 1,
        limit: 50,
      },
    );

    // Also seed the broader query key pattern
    queryClient.setQueryData(
      ["articles", { status: "published", categoryId: null, search: undefined, tag: null, limit: 50, page: 1 }],
      {
        articles: FIXTURE_ARTICLES,
        total: FIXTURE_ARTICLES.length,
        page: 1,
        limit: 50,
      },
    );

    // Seed categories
    queryClient.setQueryData(["categories"], FIXTURE_CATEGORIES);

    // Seed affiliates
    queryClient.setQueryData(["affiliates"], FIXTURE_AFFILIATES);

    setSeeded(true);
  }, [queryClient, seeded]);

  return <>{children}</>;
}

/**
 * Intercept fetch calls and return fixture data.
 * Only active in fixture mode. Does NOT intercept other URLs.
 */
function seedAdsFetch() {
  const originalFetch = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url;

    let pathname = url;
    try {
      pathname = new URL(url, window.location.origin).pathname;
    } catch (e) {
      // Fallback if URL parsing fails
    }

    if (pathname === "/api/ads") {
      return Promise.resolve(
        new Response(JSON.stringify(FIXTURE_ADS), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }
    // Also intercept tracking calls to avoid console errors
    if (pathname.match(/\/api\/ads\/[^/]+\/(impression|click)$/)) {
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    }
    if (pathname.match(/\/api\/affiliates\/[^/]+\/click$/)) {
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    }
    // Return a real article shape for detail-page checks before the list handler.
    const articleDetailMatch = pathname.match(/^\/api\/articles\/([^/]+)$/);
    if (articleDetailMatch) {
      const articleKey = decodeURIComponent(articleDetailMatch[1]);
      const article = FIXTURE_ARTICLES.find(
        (item) => item.id === articleKey || item.slug === articleKey,
      );
      return Promise.resolve(
        new Response(JSON.stringify(article ?? { error: "Article not found" }), {
          status: article ? 200 : 404,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }

    // For article lists and categories API calls, return fixture data
    if (pathname.startsWith("/api/articles") && !pathname.includes("/stats")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            articles: FIXTURE_ARTICLES,
            total: FIXTURE_ARTICLES.length,
            page: 1,
            limit: 50,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    }
    if (pathname === "/api/categories") {
      return Promise.resolve(
        new Response(JSON.stringify(FIXTURE_CATEGORIES), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }
    if (pathname === "/api/affiliates") {
      return Promise.resolve(
        new Response(JSON.stringify(FIXTURE_AFFILIATES), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }
    return originalFetch.call(window, input, init);
  } as typeof fetch;
}

// ── Fixture mode indicator ──────────────────────────────────────────

function FixtureBadge() {
  return (
    <div
      style={{
        position: "fixed",
        bottom: 12,
        left: 12,
        zIndex: 9999,
        padding: "4px 10px",
        borderRadius: 6,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: "0.04em",
        color: "#fff",
        backgroundColor: "#b45309",
        boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
        pointerEvents: "none",
        userSelect: "none",
      }}
      aria-hidden="true"
    >
      FIXTURE MODE
    </div>
  );
}

// ── Public provider ─────────────────────────────────────────────────

declare global {
  interface Window {
    __fixture_fetch_intercepted?: boolean;
  }
}

export function FixtureProvider({ children }: { children: ReactNode }) {
  if (!isFixtureMode) {
    return <>{children}</>;
  }

  // Install interceptor synchronously before children (and their queries) render
  if (typeof window !== "undefined" && !window.__fixture_fetch_intercepted) {
    seedAdsFetch();
    window.__fixture_fetch_intercepted = true;
  }

  return (
    <FixtureCacheSeeder>
      {children}
      <FixtureBadge />
    </FixtureCacheSeeder>
  );
}
