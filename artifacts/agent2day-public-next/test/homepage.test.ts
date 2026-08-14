import assert from "node:assert/strict";
import test from "node:test";
import type { PublicArticleDto, PublicCategoryDto } from "@workspace/api-zod";

import { CANONICAL_SITE_URL, resolveSiteConfig } from "../src/lib/config/site";
import { ERROR_ROBOTS_CONTENT } from "../src/lib/seo/error-robots";
import { PublicDataError } from "../src/lib/server/errors";
import {
  HOMEPAGE_CATEGORY_LIMIT,
  HOMEPAGE_DEEP_DIVE_LIMIT,
  HOMEPAGE_LATEST_NEWS_LIMIT,
  HOMEPAGE_PAGE_SIZE,
  loadHomepageData,
  loadHomepageFeedData,
  loadHomepageFeedPageData,
} from "../src/lib/server/homepage";
import {
  normalizeHomepageSearchParams,
  buildHomepageHref,
  buildCanonicalUrl,
  isHomepageFiltered,
} from "../src/lib/server/homepage-params";

// ─── Fixtures ──────────────────────────────────────────────────────────────

function article(id: string, contentType: PublicArticleDto["contentType"] = "news"): PublicArticleDto {
  return {
    id,
    slug: `${contentType}-${id}`,
    title: `Title ${id}`,
    seoTitle: null,
    summary: `Summary ${id}`,
    metaDescription: null,
    content: `Body ${id}`,
    contentType,
    contentFormat: contentType === "deep_dive" ? "markdown" : "plain",
    authorName: "Agent2Day Editorial Team",
    imageUrl: null,
    audioUrl: null,
    sourceUrl: null,
    sourceTitle: null,
    publishedAt: "2026-07-17T12:00:00.000Z",
    updatedAt: null,
    estimatedReadMinutes: 3,
    category: { id: "cat-ai", name: "AI", slug: "ai" },
    tags: [],
  };
}

function category(id: string, articleCount = 1): PublicCategoryDto {
  return { id, name: `Category ${id}`, slug: `category-${id}`, description: "", articleCount };
}

const previewConfig = resolveSiteConfig({
  DEPLOYMENT_ENVIRONMENT: "preview",
  PUBLIC_WEB_ORIGIN: "https://preview.example.test",
  CANONICAL_SITE_URL,
  PUBLIC_WEB_INDEXING_ENABLED: "false",
});

const productionPublicConfig = resolveSiteConfig({
  DEPLOYMENT_ENVIRONMENT: "production",
  API_BASE_URL: "https://api.example.test",
  PUBLIC_WEB_ORIGIN: CANONICAL_SITE_URL,
  CANONICAL_SITE_URL,
  PUBLIC_WEB_INDEXING_ENABLED: "true",
});

function loaders(news: PublicArticleDto[] = [article("hero")]) {
  return {
    getNews: async () => news,
    getDeepDives: async () => [article("deep", "deep_dive")],
    getCategories: async () => [category("one")],
  };
}

// ─── Legacy loadHomepageData tests (backward compat) ───────────────────────

test("selects the first News hero, removes it from latest, and keeps content types separate", async () => {
  const hero = article("hero");
  const latest = article("latest");
  const deep = article("deep", "deep_dive");
  const result = await loadHomepageData({
    config: productionPublicConfig,
    getNews: async (limit) => {
      assert.equal(limit, HOMEPAGE_LATEST_NEWS_LIMIT + 1);
      return [hero, latest];
    },
    getDeepDives: async (limit) => {
      assert.equal(limit, HOMEPAGE_DEEP_DIVE_LIMIT);
      return [deep];
    },
    getCategories: async () => [],
  });
  assert.equal(result.hero?.id, hero.id);
  assert.deepEqual(result.latestNews.map(({ id }) => id), [latest.id]);
  assert.deepEqual(result.deepDives.map(({ id }) => id), [deep.id]);
});

test("deduplicates records and enforces all homepage bounds", async () => {
  const news = Array.from({ length: 14 }, (_, index) => article(`news-${index}`));
  const deep = Array.from({ length: 7 }, (_, index) => article(`deep-${index}`, "deep_dive"));
  const categories = Array.from({ length: 12 }, (_, index) => category(String(index)));
  const result = await loadHomepageData({
    config: productionPublicConfig,
    getNews: async () => [news[0], { ...news[0] }, ...news.slice(1)],
    getDeepDives: async () => [deep[0], { ...deep[1], id: deep[0].id }, ...deep.slice(1)],
    getCategories: async () => [categories[0], { ...categories[1], id: categories[0].id }, ...categories.slice(1)],
  });
  assert.equal(result.latestNews.length, HOMEPAGE_LATEST_NEWS_LIMIT);
  assert.equal(result.deepDives.length, HOMEPAGE_DEEP_DIVE_LIMIT);
  assert.equal(result.categories.length, HOMEPAGE_CATEGORY_LIMIT);
  assert.equal(new Set([result.hero, ...result.latestNews].map((item) => item?.id)).size, HOMEPAGE_LATEST_NEWS_LIMIT + 1);
});

test("category labels only include unique categories backed by published content", async () => {
  const result = await loadHomepageData({
    config: productionPublicConfig,
    ...loaders(),
    getCategories: async () => [category("empty", 0), category("one"), category("one")],
  });
  assert.deepEqual(result.categories.map(({ id }) => id), ["one"]);
});

test("optional Deep Dive and category failures degrade without hiding News", async () => {
  const result = await loadHomepageData({
    config: productionPublicConfig,
    getNews: async () => [article("hero"), article("latest")],
    getDeepDives: async () => { throw new PublicDataError("timeout", "safe", "test"); },
    getCategories: async () => { throw new PublicDataError("unavailable", "safe", "test"); },
  });
  assert.equal(result.hero?.id, "hero");
  assert.deepEqual(result.deepDives, []);
  assert.deepEqual(result.categories, []);
  assert.equal(result.notices.length, 2);
});

test("preview critical failure remains useful and noindex policy is available", async () => {
  const result = await loadHomepageData({
    config: previewConfig,
    getNews: async () => { throw new PublicDataError("unavailable", "safe", "test"); },
    getDeepDives: async () => [article("deep", "deep_dive")],
    getCategories: async () => [category("one")],
  });
  assert.equal(result.hero, null);
  assert.equal(result.deepDives.length, 1);
  assert.equal(result.notices.length, 1);
  assert.equal(ERROR_ROBOTS_CONTENT, "noindex, nofollow");
});

test("preview empty News response shows a restrained status notice", async () => {
  const result = await loadHomepageData({ config: previewConfig, ...loaders([]) });
  assert.equal(result.hero, null);
  assert.match(result.notices[0] ?? "", /ยังไม่มีข่าวเผยแพร่/);
});

test("production-public rejects empty or failed critical News", async (t) => {
  await t.test("empty", async () => {
    await assert.rejects(loadHomepageData({ config: productionPublicConfig, ...loaders([]) }), /at least one published News/);
  });
  for (const categoryName of ["timeout", "unavailable", "invalid_response", "configuration"] as const) {
    await t.test(categoryName, async () => {
      await assert.rejects(
        loadHomepageData({
          config: productionPublicConfig,
          ...loaders(),
          getNews: async () => { throw new PublicDataError(categoryName, "safe", "test"); },
        }),
        (error: unknown) => error instanceof PublicDataError && error.category === categoryName,
      );
    });
  }
});

test("invalid News response is critical in production and restrained in preview", async () => {
  const invalid = { ...article("bad"), slug: "not/a/canonical/slug" };
  await assert.rejects(
    loadHomepageData({ config: productionPublicConfig, ...loaders([invalid]) }),
    (error: unknown) => error instanceof PublicDataError && error.category === "invalid_response",
  );
  const preview = await loadHomepageData({ config: previewConfig, ...loaders([invalid]) });
  assert.equal(preview.hero, null);
  assert.equal(preview.notices.length, 1);
});

// ─── P7 normalizeHomepageSearchParams ─────────────────────────────────────

test("normalizeHomepageSearchParams clamps invalid page values to 1", () => {
  const cases: Array<[string, string | undefined, number]> = [
    ["missing", undefined, 1],
    ["blank", "   ", 1],
    ["zero", "0", 1],
    ["negative", "-5", 1],
    ["non-numeric", "abc", 1],
    ["decimal one", "1.7", 1],
    ["decimal two", "2.7", 1],
    ["decimal ten", "10.5", 1],
    ["partial", "2abc", 1],
    ["exponent", "2e1", 1],
    ["signed positive", "+2", 1],
    ["unsafe integer", "9007199254740992", 1],
    ["one", "1", 1],
    ["two", "2", 2],
    ["zero padded", "02", 2],
    ["ten", "10", 10],
  ];

  for (const [name, value, expected] of cases) {
    assert.equal(
      normalizeHomepageSearchParams(value === undefined ? {} : { page: value }).page,
      expected,
      name,
    );
  }
});

test("URL-decoded plus and surrounding whitespace remain invalid page syntax", () => {
  const decodedPlus = new URLSearchParams("page=+2").get("page");

  assert.equal(decodedPlus, " 2");
  assert.equal(
    normalizeHomepageSearchParams({
      page: decodedPlus ?? undefined,
    }).page,
    1,
  );

  for (const value of [" 2", "2 ", "\t2", "2\t", "+2"]) {
    assert.equal(
      normalizeHomepageSearchParams({ page: value }).page,
      1,
      JSON.stringify(value),
    );
  }

  const result = normalizeHomepageSearchParams({
    search: " OpenAI ",
    category: " ai ",
    tag: " agents ",
    page: " 2",
  });

  assert.equal(result.search, "OpenAI");
  assert.equal(result.category, "ai");
  assert.equal(result.tag, "agents");
  assert.equal(result.page, 1);
});

test("normalized page values produce safe canonical URLs", () => {
  const baseUrl = "https://agent2day.thaiagentstudio.com";
  const decimal = normalizeHomepageSearchParams({ page: "2.7" });
  const decodedLeadingSpace = normalizeHomepageSearchParams({ page: " 2" });
  const decodedTrailingSpace = normalizeHomepageSearchParams({ page: "2 " });
  const zeroPadded = normalizeHomepageSearchParams({ page: "02" });

  assert.equal(buildCanonicalUrl(baseUrl, decimal), `${baseUrl}/`);
  assert.equal(buildCanonicalUrl(baseUrl, decodedLeadingSpace), `${baseUrl}/`);
  assert.equal(buildCanonicalUrl(baseUrl, decodedTrailingSpace), `${baseUrl}/`);
  assert.equal(buildCanonicalUrl(baseUrl, zeroPadded), `${baseUrl}/?page=2`);
});

test("normalizeHomepageSearchParams extracts filter params", () => {
  const params = normalizeHomepageSearchParams({
    search: "OpenAI",
    category: "ai-news",
    tag: "security",
    page: "3",
  });
  assert.equal(params.search, "OpenAI");
  assert.equal(params.category, "ai-news");
  assert.equal(params.tag, "security");
  assert.equal(params.page, 3);
});

test("buildHomepageHref produces canonical ordered URL", () => {
  assert.equal(buildHomepageHref({}), "/");
  assert.equal(buildHomepageHref({ page: 1 }), "/");
  assert.equal(buildHomepageHref({ page: 2 }), "/?page=2");
  assert.equal(buildHomepageHref({ category: "ai-news" }), "/?category=ai-news");
  assert.equal(buildHomepageHref({ tag: "security" }), "/?tag=security");
  assert.equal(buildHomepageHref({ search: "OpenAI" }), "/?search=OpenAI");
  // Order: category → tag → search → page
  assert.equal(
    buildHomepageHref({ category: "ai", tag: "ml", search: "GPT", page: 3 }),
    "/?category=ai&tag=ml&search=GPT&page=3",
  );
  // Never emits page=1
  assert.equal(buildHomepageHref({ category: "ai", page: 1 }), "/?category=ai");
});

test("buildCanonicalUrl combines base and href correctly", () => {
  assert.equal(
    buildCanonicalUrl("https://agent2day.thaiagentstudio.com", { category: null, tag: null, search: null, page: 1 }),
    "https://agent2day.thaiagentstudio.com/",
  );
  assert.equal(
    buildCanonicalUrl("https://agent2day.thaiagentstudio.com", { category: null, tag: null, search: null, page: 2 }),
    "https://agent2day.thaiagentstudio.com/?page=2",
  );
});

test("isHomepageFiltered detects active filters", () => {
  assert.equal(isHomepageFiltered({ category: null, tag: null, search: null, page: 1 }), false);
  assert.equal(isHomepageFiltered({ category: "ai", tag: null, search: null, page: 1 }), true);
  assert.equal(isHomepageFiltered({ category: null, tag: "ml", search: null, page: 1 }), true);
  assert.equal(isHomepageFiltered({ category: null, tag: null, search: "GPT", page: 1 }), true);
});

// ─── P7 loadHomepageFeedData ───────────────────────────────────────────────

function makeFeed(articles: PublicArticleDto[], total?: number) {
  const t = total ?? articles.length;
  return {
    articles,
    total: t,
    page: 1,
    limit: HOMEPAGE_PAGE_SIZE,
    totalPages: t > 0 ? Math.ceil(t / HOMEPAGE_PAGE_SIZE) : 0,
  };
}

test("P7 page 1 no-filter: hero is articles[0], feed is articles[1..], hero not in feed", async () => {
  const news = Array.from({ length: 12 }, (_, i) => article(`n${i}`));
  const result = await loadHomepageFeedData({
    params: { category: null, tag: null, search: null, page: 1 },
    config: productionPublicConfig,
    getFeed: async () => makeFeed(news, 24),
    getDeepDives: async () => [],
    getCategories: async () => [],
  });
  assert.equal(result.hero?.id, news[0].id);
  assert.equal(result.articles.length, 11, "Feed should have 11 items (12 - 1 hero)");
  assert.equal(result.isFiltered, false);
  // Hero must not appear in feed
  assert.ok(!result.articles.some((a) => a.id === news[0].id), "Hero must not be in feed");
});

test("P7 page 1 with fewer than 12 articles: hero + remaining feed", async () => {
  const news = [article("hero"), article("a"), article("b")];
  const result = await loadHomepageFeedData({
    params: { category: null, tag: null, search: null, page: 1 },
    config: previewConfig,
    getFeed: async () => makeFeed(news, 3),
    getDeepDives: async () => [],
    getCategories: async () => [],
  });
  assert.equal(result.hero?.id, "hero");
  assert.equal(result.articles.length, 2);
});

test("P7 page 2: no hero, full feed", async () => {
  const news = Array.from({ length: 12 }, (_, i) => article(`n${i}`));
  const result = await loadHomepageFeedData({
    params: { category: null, tag: null, search: null, page: 2 },
    config: productionPublicConfig,
    getFeed: async () => ({ ...makeFeed(news, 36), page: 2 }),
    getDeepDives: async () => [],
    getCategories: async () => [],
  });
  assert.equal(result.hero, null, "No hero on page 2");
  assert.equal(result.articles.length, 12, "Full 12 items on page 2");
  assert.equal(result.page, 2);
  assert.equal(result.totalPages, 3);
});

test("P7 filtered by search: no hero, full feed", async () => {
  const news = Array.from({ length: 8 }, (_, i) => article(`s${i}`));
  const result = await loadHomepageFeedData({
    params: { category: null, tag: null, search: "OpenAI", page: 1 },
    config: productionPublicConfig,
    getFeed: async () => makeFeed(news, 8),
    getDeepDives: async () => [],
    getCategories: async () => [],
  });
  assert.equal(result.hero, null, "No hero when search is active");
  assert.equal(result.articles.length, 8);
  assert.equal(result.isFiltered, true);
});

test("P7 filtered by category: no hero, full feed", async () => {
  const news = Array.from({ length: 5 }, (_, i) => article(`c${i}`));
  const result = await loadHomepageFeedData({
    params: { category: "ai-news", tag: null, search: null, page: 1 },
    config: productionPublicConfig,
    getFeed: async () => makeFeed(news, 5),
    getDeepDives: async () => [],
    getCategories: async () => [],
  });
  assert.equal(result.hero, null, "No hero when category filter is active");
  assert.equal(result.isFiltered, true);
});

test("P7 filtered by tag: no hero, full feed", async () => {
  const news = Array.from({ length: 3 }, (_, i) => article(`t${i}`));
  const result = await loadHomepageFeedData({
    params: { category: null, tag: "security", search: null, page: 1 },
    config: productionPublicConfig,
    getFeed: async () => makeFeed(news, 3),
    getDeepDives: async () => [],
    getCategories: async () => [],
  });
  assert.equal(result.hero, null, "No hero when tag filter is active");
  assert.equal(result.isFiltered, true);
});

test("P7 empty filter results: returns HTTP 200 (articles=[], no throw)", async () => {
  const result = await loadHomepageFeedData({
    params: { category: null, tag: null, search: "unknownquery99999", page: 1 },
    config: productionPublicConfig,
    getFeed: async () => makeFeed([], 0),
    getDeepDives: async () => [],
    getCategories: async () => [],
  });
  assert.equal(result.articles.length, 0);
  assert.equal(result.hero, null);
  assert.equal(result.totalPages, 0);
});

test("P7 totalPages calculation is correct", async () => {
  const news = Array.from({ length: HOMEPAGE_PAGE_SIZE }, (_, i) => article(`n${i}`));
  const result24 = await loadHomepageFeedData({
    params: { category: null, tag: null, search: null, page: 1 },
    config: productionPublicConfig,
    getFeed: async () => makeFeed(news, 24),
    getDeepDives: async () => [],
    getCategories: async () => [],
  });
  assert.equal(result24.totalPages, 2, "24 articles / 12 per page = 2 pages");

  const result13 = await loadHomepageFeedData({
    params: { category: null, tag: null, search: null, page: 1 },
    config: productionPublicConfig,
    getFeed: async () => makeFeed(news, 13),
    getDeepDives: async () => [],
    getCategories: async () => [],
  });
  assert.equal(result13.totalPages, 2, "13 articles / 12 per page = 2 pages");
});

test("P7 invalid page clamped: page 0 treated as page 1 by normalizer", () => {
  const params = normalizeHomepageSearchParams({ page: "0" });
  assert.equal(params.page, 1);
});

test("P7 out-of-range page detection: page > totalPages and results exist", async () => {
  // The notFound() call happens in page.tsx, not in loadHomepageFeedData.
  // Here we verify that totalPages is correctly reported so page.tsx can call notFound().
  const news = Array.from({ length: 5 }, (_, i) => article(`n${i}`));
  const result = await loadHomepageFeedData({
    params: { category: null, tag: null, search: null, page: 9999 },
    config: productionPublicConfig,
    getFeed: async () => ({ ...makeFeed(news, 5), page: 9999 }),
    getDeepDives: async () => [],
    getCategories: async () => [],
  });
  assert.equal(result.totalPages, 1, "5 articles = 1 page");
  assert.ok(result.page > result.totalPages, "page 9999 > totalPages 1, caller should 404");
});

test("P7 HOMEPAGE_PAGE_SIZE is 12", () => {
  assert.equal(HOMEPAGE_PAGE_SIZE, 12);
});

test("P7 page-data policy returns the exact successful feed result", async () => {
  const expected = await loadHomepageFeedData({
    params: { category: null, tag: null, search: null, page: 1 },
    config: previewConfig,
    getFeed: async () => makeFeed([article("hero"), article("feed")], 2),
    getDeepDives: async () => [],
    getCategories: async () => [],
  });

  const result = await loadHomepageFeedPageData({
    params: { category: null, tag: null, search: null, page: 1 },
    config: previewConfig,
    getData: async () => expected,
  });

  assert.equal(result, expected);
});

test("P7 page-data policy degrades an unexpected preview failure to null", async () => {
  const result = await loadHomepageFeedPageData({
    params: { category: null, tag: null, search: null, page: 1 },
    config: previewConfig,
    getData: async () => {
      throw new Error("internal preview detail");
    },
  });

  assert.equal(result, null);
});

test("P7 page-data policy rethrows the original production-public error", async () => {
  const original = new Error("critical production failure");

  await assert.rejects(
    loadHomepageFeedPageData({
      params: { category: null, tag: null, search: null, page: 1 },
      config: productionPublicConfig,
      getData: async () => {
        throw original;
      },
    }),
    (error: unknown) => error === original,
  );
});

test("P7 page-data policy preserves production-public empty Feed rejection", async () => {
  await assert.rejects(
    loadHomepageFeedPageData({
      params: { category: null, tag: null, search: null, page: 1 },
      config: productionPublicConfig,
      getData: (params) =>
        loadHomepageFeedData({
          params,
          config: productionPublicConfig,
          getFeed: async () => makeFeed([], 0),
          getDeepDives: async () => [],
          getCategories: async () => [],
        }),
    }),
    /at least one published News/,
  );
});

test("P7 optional Deep Dive and category failures remain non-critical", async () => {
  const result = await loadHomepageFeedData({
    params: { category: null, tag: null, search: null, page: 1 },
    config: productionPublicConfig,
    getFeed: async () => makeFeed([article("hero"), article("feed")], 2),
    getDeepDives: async () => {
      throw new PublicDataError("timeout", "safe", "test");
    },
    getCategories: async () => {
      throw new PublicDataError("unavailable", "safe", "test");
    },
  });

  assert.equal(result.hero?.id, "hero");
  assert.equal(result.articles.length, 1);
  assert.deepEqual(result.deepDives, []);
  assert.deepEqual(result.categories, []);
  assert.equal(result.notices.length, 2);
});
