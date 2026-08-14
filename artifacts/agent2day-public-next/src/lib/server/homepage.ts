import "server-only";

import { cache } from "react";
import type { PublicArticleDto, PublicCategoryDto } from "@workspace/api-zod";
import { getCanonicalArticlePath } from "@workspace/article-presentation";

import { isProductionPublicWeb } from "../config/robots";
import { siteConfig, type SiteConfig } from "../config/site";
import { getLatestPublicArticles, getPublicDeepDives, getPublicArticlesFeed } from "./articles";
import type { PublicDataOptions } from "./articles";
import { getPublicCategories } from "./categories";
import {
  classifyPublicDataError,
  PublicDataError,
  publicErrorMessage,
} from "./errors";
import type { HomepageParams } from "./homepage-params";

export const HOMEPAGE_LATEST_NEWS_LIMIT = 8;
export const HOMEPAGE_DEEP_DIVE_LIMIT = 4;
export const HOMEPAGE_CATEGORY_LIMIT = 8;
const HOMEPAGE_NEWS_REQUEST_LIMIT = HOMEPAGE_LATEST_NEWS_LIMIT + 1;

/** Page size for the new paginated homepage feed (P7 UI Recovery). */
export const HOMEPAGE_PAGE_SIZE = 12;

/** Legacy homepage data shape — kept for backward compatibility with existing tests. */
export interface HomepageData {
  hero: PublicArticleDto | null;
  latestNews: PublicArticleDto[];
  deepDives: PublicArticleDto[];
  categories: PublicCategoryDto[];
  notices: string[];
}

/**
 * Paginated homepage feed data shape (P7 UI Recovery).
 *
 * - `hero` is set only on page 1 with no active filter.
 * - `articles` is the visible feed (excludes hero to prevent duplication).
 * - `isFiltered` is true when any search/category/tag filter is active.
 */
export interface HomepageFeedData {
  hero: PublicArticleDto | null;
  articles: PublicArticleDto[];
  deepDives: PublicArticleDto[];
  categories: PublicCategoryDto[];
  total: number;
  page: number;
  totalPages: number;
  isFiltered: boolean;
  notices: string[];
}

interface HomepageDataOptions {
  config?: SiteConfig;
  getNews?: (limit: number) => Promise<PublicArticleDto[]>;
  getDeepDives?: (limit: number) => Promise<PublicArticleDto[]>;
  getCategories?: () => Promise<PublicCategoryDto[]>;
}

function assertCanonicalArticles(
  articles: PublicArticleDto[],
  contentType: PublicArticleDto["contentType"],
  operation: string,
): PublicArticleDto[] {
  if (articles.some((article) => article.contentType !== contentType || !getCanonicalArticlePath(article))) {
    throw new PublicDataError(
      "invalid_response",
      "Homepage content contains an invalid canonical article",
      operation,
    );
  }
  return articles;
}

function deduplicateArticles(articles: PublicArticleDto[]): PublicArticleDto[] {
  const ids = new Set<string>();
  const slugs = new Set<string>();
  return articles.filter((article) => {
    if (ids.has(article.id) || slugs.has(article.slug)) return false;
    ids.add(article.id);
    slugs.add(article.slug);
    return true;
  });
}

function normalizeCategories(categories: PublicCategoryDto[]): PublicCategoryDto[] {
  const ids = new Set<string>();
  const slugs = new Set<string>();
  return categories.filter((category) => {
    if (category.articleCount < 1 || ids.has(category.id) || slugs.has(category.slug)) return false;
    ids.add(category.id);
    slugs.add(category.slug);
    return true;
  }).slice(0, HOMEPAGE_CATEGORY_LIMIT);
}

function sectionNotice(section: string, error: unknown): string {
  return `${section}: ${publicErrorMessage(classifyPublicDataError(error))}`;
}

function criticalNewsError(error: unknown): PublicDataError | Error {
  if (error instanceof PublicDataError || (error instanceof Error && error.name === "SiteConfigurationError")) {
    return error;
  }
  return new PublicDataError(
    classifyPublicDataError(error),
    "Public homepage News load failed",
    "loadHomepageData",
    undefined,
    { cause: error },
  );
}

export async function loadHomepageData({
  config = siteConfig,
  getNews = getLatestPublicArticles,
  getDeepDives = getPublicDeepDives,
  getCategories = getPublicCategories,
}: HomepageDataOptions = {}): Promise<HomepageData> {
  const [newsResult, deepDiveResult, categoryResult] = await Promise.allSettled([
    getNews(HOMEPAGE_NEWS_REQUEST_LIMIT),
    getDeepDives(HOMEPAGE_DEEP_DIVE_LIMIT),
    getCategories(),
  ]);

  const notices: string[] = [];
  let news: PublicArticleDto[] = [];

  if (newsResult.status === "fulfilled") {
    try {
      news = deduplicateArticles(assertCanonicalArticles(newsResult.value, "news", "loadHomepageNews"));
    } catch (error) {
      if (isProductionPublicWeb(config)) throw criticalNewsError(error);
      notices.push(sectionNotice("ข่าวล่าสุด", error));
    }
  } else if (isProductionPublicWeb(config)) {
    throw criticalNewsError(newsResult.reason);
  } else {
    notices.push(sectionNotice("ข่าวล่าสุด", newsResult.reason));
  }

  if (news.length === 0 && isProductionPublicWeb(config)) {
    throw new PublicDataError(
      "unavailable",
      "Public homepage requires at least one published News article",
      "loadHomepageData",
      503,
    );
  }
  if (news.length === 0 && notices.length === 0) {
    notices.push("ข่าวล่าสุด: ยังไม่มีข่าวเผยแพร่ที่พร้อมแสดงผล");
  }

  let deepDives: PublicArticleDto[] = [];
  if (deepDiveResult.status === "fulfilled") {
    try {
      deepDives = deduplicateArticles(
        assertCanonicalArticles(deepDiveResult.value, "deep_dive", "loadHomepageDeepDives"),
      ).slice(0, HOMEPAGE_DEEP_DIVE_LIMIT);
    } catch (error) {
      notices.push(sectionNotice("Deep Dive", error));
    }
  } else {
    notices.push(sectionNotice("Deep Dive", deepDiveResult.reason));
  }

  let categories: PublicCategoryDto[] = [];
  if (categoryResult.status === "fulfilled") {
    categories = normalizeCategories(categoryResult.value);
  } else {
    notices.push(sectionNotice("หัวข้อข่าว", categoryResult.reason));
  }

  return {
    hero: news[0] ?? null,
    latestNews: news.slice(1, HOMEPAGE_NEWS_REQUEST_LIMIT),
    deepDives,
    categories,
    notices,
  };
}

export const getHomepageData = cache(() => loadHomepageData());

// ─── P7 UI Recovery: Paginated Feed ──────────────────────────────────────────

interface LoadHomepageFeedOptions {
  params: HomepageParams;
  config?: SiteConfig;
  getFeed?: typeof getPublicArticlesFeed;
  getDeepDives?: (limit: number) => Promise<PublicArticleDto[]>;
  getCategories?: () => Promise<PublicCategoryDto[]>;
  dataOptions?: PublicDataOptions;
}

/**
 * Load paginated homepage feed data for the P7 UI Recovery homepage.
 *
 * Hero rules:
 *   - `hero` is set only on page 1 with no active filter/search.
 *   - `hero` is removed from `articles` to prevent duplication.
 *   - On page 2+ or when filtered, `hero` is null.
 */
export async function loadHomepageFeedData({
  params,
  config = siteConfig,
  getFeed = getPublicArticlesFeed,
  getDeepDives = getPublicDeepDives,
  getCategories = getPublicCategories,
  dataOptions = {},
}: LoadHomepageFeedOptions): Promise<HomepageFeedData> {
  const isFiltered = !!(params.search || params.category || params.tag);
  const notices: string[] = [];

  // Fetch feed, deep dives, and categories in parallel.
  const [feedResult, deepDiveResult, categoryResult] = await Promise.allSettled([
    getFeed({
      page: params.page,
      limit: HOMEPAGE_PAGE_SIZE,
      category: params.category,
      tag: params.tag,
      search: params.search,
      ...dataOptions,
    }),
    getDeepDives(HOMEPAGE_DEEP_DIVE_LIMIT),
    getCategories(),
  ]);

  // Feed — critical section
  let feedArticles: PublicArticleDto[] = [];
  let total = 0;
  let totalPages = 0;
  let responsePage = params.page;

  if (feedResult.status === "fulfilled") {
    feedArticles = feedResult.value.articles;
    total = feedResult.value.total;
    totalPages = feedResult.value.totalPages;
    responsePage = feedResult.value.page;
  } else {
    if (isProductionPublicWeb(config)) {
      throw criticalNewsError(feedResult.reason);
    }
    notices.push(sectionNotice("ข่าวล่าสุด", feedResult.reason));
  }

  // Enforce: production requires at least one result on page 1 with no filter.
  if (feedArticles.length === 0 && !isFiltered && params.page === 1 && isProductionPublicWeb(config)) {
    throw new PublicDataError(
      "unavailable",
      "Public homepage requires at least one published News article",
      "loadHomepageFeedData",
      503,
    );
  }

  // Hero: only on page 1 with no active filter
  let hero: PublicArticleDto | null = null;
  let articles = feedArticles;

  if (!isFiltered && params.page === 1 && feedArticles.length > 0) {
    hero = feedArticles[0];
    articles = feedArticles.slice(1);
  }

  // Deep Dives — optional; failure is non-critical
  let deepDives: PublicArticleDto[] = [];
  if (deepDiveResult.status === "fulfilled") {
    try {
      deepDives = deduplicateArticles(
        assertCanonicalArticles(deepDiveResult.value, "deep_dive", "loadHomepageFeedDeepDives"),
      ).slice(0, HOMEPAGE_DEEP_DIVE_LIMIT);
    } catch (error) {
      notices.push(sectionNotice("Deep Dive", error));
    }
  } else {
    notices.push(sectionNotice("Deep Dive", deepDiveResult.reason));
  }

  // Categories — optional; failure is non-critical
  let categories: PublicCategoryDto[] = [];
  if (categoryResult.status === "fulfilled") {
    categories = normalizeCategories(categoryResult.value);
  } else {
    notices.push(sectionNotice("หัวข้อข่าว", categoryResult.reason));
  }

  return {
    hero,
    articles,
    deepDives,
    categories,
    total,
    page: responsePage,
    totalPages,
    isFiltered,
    notices,
  };
}

const getCachedHomepageFeedData = cache(
  (
    category: string | null,
    tag: string | null,
    search: string | null,
    page: number,
  ) =>
    loadHomepageFeedData({
      params: { category, tag, search, page },
    }),
);

export function getHomepageFeedData(
  params: HomepageParams,
): Promise<HomepageFeedData> {
  return getCachedHomepageFeedData(
    params.category,
    params.tag,
    params.search,
    params.page,
  );
}

interface LoadHomepageFeedPageOptions {
  params: HomepageParams;
  config?: SiteConfig;
  getData?: (params: HomepageParams) => Promise<HomepageFeedData>;
}

export async function loadHomepageFeedPageData({
  params,
  config = siteConfig,
  getData = getHomepageFeedData,
}: LoadHomepageFeedPageOptions): Promise<HomepageFeedData | null> {
  try {
    return await getData(params);
  } catch (error) {
    if (isProductionPublicWeb(config)) throw error;
    return null;
  }
}
