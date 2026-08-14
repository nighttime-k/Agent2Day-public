/**
 * P7 UI Recovery — Homepage URL ↔ API parameter helpers.
 *
 * Canonical query-parameter order: category → tag → search → page
 * Rules:
 *  - Never emit `page=1` in canonical URLs
 *  - Strip empty/falsy values
 *  - Preserve active filters during pagination
 *  - URL param `category` maps to API param `categoryId`
 */

export interface HomepageParams {
  /** URL `category` param — maps to `categoryId` in API requests */
  category: string | null;
  /** URL/API `tag` param */
  tag: string | null;
  /** URL/API `search` param */
  search: string | null;
  /** Current page, always ≥ 1 */
  page: number;
}

/** Raw searchParams from Next.js (before normalization). */
export type RawSearchParams = Record<string, string | string[] | undefined>;

/** Extract the first URL-decoded string value without changing its syntax. */
function firstRawString(value: string | string[] | undefined): string | null {
  if (value === undefined) return null;
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" && first.length > 0 ? first : null;
}

/** Extract and trim the first user-facing filter value. */
function firstString(value: string | string[] | undefined): string | null {
  return firstRawString(value)?.trim() || null;
}

/**
 * Normalize raw Next.js searchParams into typed HomepageParams.
 * Search parameters are already URL-decoded. Page syntax is validated without
 * trimming, while user-facing filter values remain trimmed.
 * Invalid page values (NaN, 0, negative, decimal) clamp to 1.
 */
export function normalizeHomepageSearchParams(raw: RawSearchParams): HomepageParams {
  const rawPage = firstRawString(raw["page"]);
  const parsedPage = rawPage && /^\d+$/u.test(rawPage) ? Number(rawPage) : NaN;
  const page = Number.isSafeInteger(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  return {
    category: firstString(raw["category"]),
    tag: firstString(raw["tag"]),
    search: firstString(raw["search"]),
    page,
  };
}

/** Returns true when any filter (search / category / tag) is active. */
export function isHomepageFiltered(params: HomepageParams): boolean {
  return !!(params.search || params.category || params.tag);
}

/**
 * Build a Next.js internal href for the homepage with the given params.
 * Canonical order: category → tag → search → page
 * Never emits `page=1`.
 */
export function buildHomepageHref(params: Partial<HomepageParams> & { page?: number }): string {
  const parts: string[] = [];

  if (params.category) parts.push(`category=${encodeURIComponent(params.category)}`);
  if (params.tag) parts.push(`tag=${encodeURIComponent(params.tag)}`);
  if (params.search) parts.push(`search=${encodeURIComponent(params.search)}`);
  if (params.page && params.page > 1) parts.push(`page=${params.page}`);

  return parts.length > 0 ? `/?${parts.join("&")}` : "/";
}

/**
 * Build the API query string from homepage params.
 * Maps `category` → `categoryId`; passes `tag`, `search`, `page`, `limit`.
 * Always adds `status=published&contentType=news`.
 */
export function buildPublicFeedQuery(
  params: HomepageParams & { limit: number },
): string {
  const qs = new URLSearchParams();
  qs.set("status", "published");
  qs.set("contentType", "news");
  qs.set("page", String(params.page));
  qs.set("limit", String(params.limit));
  if (params.category) qs.set("categoryId", params.category);
  if (params.tag) qs.set("tag", params.tag);
  if (params.search) qs.set("search", params.search);
  return qs.toString();
}

/**
 * Build the canonical URL string for metadata.
 * Strips `page=1`, applies fixed param ordering.
 */
export function buildCanonicalUrl(baseUrl: string, params: HomepageParams): string {
  const href = buildHomepageHref(params);
  // href is "/" or "/?..." — combine with base origin
  const base = baseUrl.replace(/\/$/, "");
  return href === "/" ? `${base}/` : `${base}${href}`;
}
