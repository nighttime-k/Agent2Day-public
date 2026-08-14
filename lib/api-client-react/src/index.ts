import { useQuery } from "@tanstack/react-query";

// Types
export interface Article {
  id: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  contentType?: "news" | "deep_dive";
  contentFormat?: "plain" | "markdown";
  authorName?: string;
  seoTitle?: string | null;
  metaDescription?: string | null;
  estimatedReadMinutes?: number;
  imageUrl?: string | null;
  imagePrompt?: string | null;
  audioUrl?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  categorySlug?: string | null;
  tags?: Array<{ name: string; slug: string }>;
  tagSlugs?: string[];
  status: string;
  sourceUrl?: string;
  sourceTitle?: string;
  sourceHash?: string;
  cleanedContent?: string;
  processingStatus?: string;
  failureStep?: string;
  failureReason?: string;
  lastErrorAt?: string;
  retryCount?: number;
  selectionReason?: string;
  relevanceScore?: number;
  freshnessScore?: number;
  riskFlags?: string[];
  errorReason?: string;
  viewCount?: number;
  publishedAt?: string;
  updatedAt?: string;
  createdAt: string;
  convertedAt?: string;
  longFormDraft?: {
    title: string;
    summary?: string;
    content: string;
    categorySlug?: string;
    imageUrl?: string | null;
    audioUrl?: string | null;
    sourceUrl?: string | null;
    sourceTitle?: string;
    tags?: Array<{ name: string; slug: string }>;
    tagSlugs?: string[];
    authorName?: string;
    seoTitle?: string;
    metaDescription?: string;
    contentFormat?: "plain" | "markdown";
    updatedAt?: string;
  } | null;
  affiliateLinks?: Array<{
    id: string;
    name: string;
    url: string;
    logoUrl?: string | null;
    description?: string | null;
  }>;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  articleCount?: number;
  createdAt?: string;
}

export interface AffiliateItem {
  id: string;
  name: string;
  url: string;
  logoUrl?: string;
  description?: string;
  keywords?: string[];
  commission?: string;
  isActive: boolean;
  clickCount?: number;
  createdAt?: string;
}

export interface AdItem {
  id: string;
  name: string;
  provider: string;
  placement: string;
  adType?: "banner" | "social_bar" | "popunder" | "adsense_loader" | "custom";
  priority?: number;
  adCode?: string;
  isActive: boolean;
  clickCount?: number;
  impressionCount?: number;
  createdAt?: string;
}

// 1. Get Article Query Key
export function getGetArticleQueryKey(id: string | number) {
  return ["article", String(id)];
}

// 2. Fetcher helpers
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly statusText: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type AuthTokenProvider = () => string | null | undefined | Promise<string | null | undefined>;

let authTokenProvider: AuthTokenProvider | null = null;

export function setAuthTokenProvider(provider: AuthTokenProvider | null) {
  authTokenProvider = provider;
}

async function withAuthHeaders(options?: RequestInit): Promise<RequestInit | undefined> {
  const token = authTokenProvider ? await authTokenProvider() : null;
  if (!token) return options;

  const headers = new Headers(options?.headers);
  headers.set("Authorization", `Bearer ${token}`);

  return {
    ...options,
    headers,
  };
}

const defaultFetch = async (url: string, options?: RequestInit) => {
  const res = await fetch(url, await withAuthHeaders(options));
  if (!res.ok) {
    throw new ApiError(`API error: ${res.status} ${res.statusText}`, res.status, res.statusText);
  }
  return res.json();
};

// 3. Hooks
export function useGetArticle(id: string | number, options?: any) {
  const enabled = options?.query?.enabled !== false && !!id;
  const qKey = options?.query?.queryKey || getGetArticleQueryKey(id);

  return useQuery<Article, Error>({
    queryKey: qKey,
    queryFn: () => defaultFetch(`/api/articles/${id}`),
    enabled,
    ...options?.query,
  });
}

export function useListArticles(params?: { categoryId?: string | null; limit?: number; status?: string; search?: string; tag?: string; page?: number; contentType?: "news" | "deep_dive" }, options?: any) {
  const queryParams = new URLSearchParams();
  if (params?.categoryId) queryParams.append("categoryId", params?.categoryId);
  if (params?.limit) queryParams.append("limit", String(params?.limit));
  if (params?.status) queryParams.append("status", params?.status);
  if (params?.search) queryParams.append("search", params?.search);
  if (params?.tag) queryParams.append("tag", params?.tag);
  if (params?.page) queryParams.append("page", String(params?.page));
  if (params?.contentType) queryParams.append("contentType", params.contentType);

  const queryString = queryParams.toString();
  const url = `/api/articles${queryString ? `?${queryString}` : ""}`;

  return useQuery<{ articles: Article[]; total: number; page: number; limit: number; pagination?: any }, Error>({
    queryKey: ["articles", params],
    queryFn: async () => {
      const data = await defaultFetch(url);
      // Let's handle both array and paginated object formats
      return data;
    },
    ...options?.query,
  });
}

export function useListCategories(options?: any) {
  return useQuery<Category[], Error>({
    queryKey: ["categories"],
    queryFn: () => defaultFetch("/api/categories"),
    ...options?.query,
  });
}

export function useListAffiliates(options?: any) {
  return useQuery<AffiliateItem[], Error>({
    queryKey: ["affiliates"],
    queryFn: () => defaultFetch("/api/affiliates"),
    ...options?.query,
  });
}

export function useListAds(options?: any) {
  return useQuery<AdItem[], Error>({
    queryKey: ["ads"],
    queryFn: () => defaultFetch("/api/ads"),
    ...options?.query,
  });
}

export function useGetArticleStats(options?: any) {
  return useQuery<any, Error>({
    queryKey: ["article_stats"],
    queryFn: () => defaultFetch("/api/articles/stats"),
    ...options?.query,
  });
}
