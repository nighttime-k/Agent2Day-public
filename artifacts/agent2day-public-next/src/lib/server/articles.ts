import "server-only";

import {
  PublicArticleApiResponseSchema,
  PublicArticleListApiResponseSchema,
  type PublicArticleDto,
} from "@workspace/api-zod";
import {
  getCanonicalArticlePath,
  getCanonicalSlug,
  type ArticleContentType,
} from "@workspace/article-presentation";

import { requestPublicApi } from "./api-client";
import { PublicDataError } from "./errors";

export interface PublicDataOptions {
  signal?: AbortSignal;
  baseUrl?: URL;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface PublicArticleResolution {
  article: PublicArticleDto;
  canonicalPath: string;
  isCanonicalIdentifier: boolean;
}

function decodeRouteIdentifier(identifier: string): string | null {
  try {
    return decodeURIComponent(identifier);
  } catch {
    return null;
  }
}

function safeLimit(limit: number): number {
  return Math.max(1, Math.min(12, Math.trunc(limit)));
}

function requestOptions(options: PublicDataOptions) {
  return {
    signal: options.signal,
    baseUrl: options.baseUrl,
    fetchImpl: options.fetchImpl,
    timeoutMs: options.timeoutMs,
  };
}

export async function resolvePublicArticle(
  identifier: string,
  expectedType: ArticleContentType,
  options: PublicDataOptions = {},
): Promise<PublicArticleResolution> {
  const decodedIdentifier = decodeRouteIdentifier(identifier);
  const safeIdentifier = decodedIdentifier
    ? getCanonicalSlug({ slug: decodedIdentifier })
    : null;
  if (!safeIdentifier || safeIdentifier !== decodedIdentifier) {
    throw new PublicDataError(
      "not_found",
      "Invalid public article slug",
      "getPublicArticleBySlug",
      404,
    );
  }

  const article = await requestPublicApi({
    path: `/api/articles/${encodeURIComponent(safeIdentifier)}`,
    operation:
      expectedType === "news"
        ? "getPublicNewsArticleBySlug"
        : "getPublicDeepDiveBySlug",
    schema: PublicArticleApiResponseSchema,
    notFoundOn404: true,
    ...requestOptions(options),
  });

  const canonicalPath = getCanonicalArticlePath(article);
  if (!canonicalPath) {
    throw new PublicDataError(
      "invalid_response",
      "Public article has no canonical path",
      "resolvePublicArticle",
    );
  }
  if (article.contentType !== expectedType) {
    throw new PublicDataError(
      "wrong_content_type",
      "Public article belongs to a different content route",
      "resolvePublicArticle",
      undefined,
      undefined,
      canonicalPath,
    );
  }

  return {
    article,
    canonicalPath,
    isCanonicalIdentifier: safeIdentifier === article.slug,
  };
}

export function getPublicNewsArticleBySlug(
  identifier: string,
  options: PublicDataOptions = {},
) {
  return resolvePublicArticle(identifier, "news", options);
}

export function getPublicDeepDiveBySlug(
  identifier: string,
  options: PublicDataOptions = {},
) {
  return resolvePublicArticle(identifier, "deep_dive", options);
}

export async function getLatestPublicArticles(
  limit = 6,
  options: PublicDataOptions = {},
): Promise<PublicArticleDto[]> {
  const response = await requestPublicApi({
    path: `/api/articles?status=published&contentType=news&page=1&limit=${safeLimit(limit)}`,
    operation: "getLatestPublicArticles",
    schema: PublicArticleListApiResponseSchema,
    ...requestOptions(options),
  });
  if (response.articles.some((article) => article.contentType !== "news")) {
    throw new PublicDataError(
      "invalid_response",
      "News list contained the wrong content type",
      "getLatestPublicArticles",
    );
  }
  return response.articles;
}

export async function getPublicDeepDives(
  limit = 6,
  options: PublicDataOptions = {},
): Promise<PublicArticleDto[]> {
  const response = await requestPublicApi({
    path: `/api/articles?status=published&contentType=deep_dive&page=1&limit=${safeLimit(limit)}`,
    operation: "getPublicDeepDives",
    schema: PublicArticleListApiResponseSchema,
    ...requestOptions(options),
  });
  if (
    response.articles.some((article) => article.contentType !== "deep_dive")
  ) {
    throw new PublicDataError(
      "invalid_response",
      "Deep Dive list contained the wrong content type",
      "getPublicDeepDives",
    );
  }
  return response.articles;
}

export interface PublicArticleFeedResult {
  articles: PublicArticleDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PublicArticleFeedOptions extends PublicDataOptions {
  page?: number;
  limit?: number;
  /** URL `category` param — sent as `categoryId` to the API */
  category?: string | null;
  tag?: string | null;
  search?: string | null;
}

/**
 * Paginated public news article feed for the homepage.
 *
 * Maps URL `category` param → API `categoryId`.
 * `safeLimit` enforces max 12 to avoid full-content payload bloat.
 */
export async function getPublicArticlesFeed(
  options: PublicArticleFeedOptions = {},
): Promise<PublicArticleFeedResult> {
  const page = Math.max(1, Math.trunc(options.page ?? 1));
  const limit = safeLimit(options.limit ?? 12);

  const qs = new URLSearchParams();
  qs.set("status", "published");
  qs.set("contentType", "news");
  qs.set("page", String(page));
  qs.set("limit", String(limit));
  if (options.category) qs.set("categoryId", options.category);
  if (options.tag) qs.set("tag", options.tag);
  if (options.search) qs.set("search", options.search);

  const response = await requestPublicApi({
    path: `/api/articles?${qs.toString()}`,
    operation: "getPublicArticlesFeed",
    schema: PublicArticleListApiResponseSchema,
    ...requestOptions(options),
  });

  if (response.articles.some((article) => article.contentType !== "news")) {
    throw new PublicDataError(
      "invalid_response",
      "Feed article list contained the wrong content type",
      "getPublicArticlesFeed",
    );
  }

  const totalPages = response.total > 0 ? Math.ceil(response.total / limit) : 0;

  return {
    articles: response.articles,
    total: response.total,
    page: response.page,
    limit: response.limit,
    totalPages,
  };
}
