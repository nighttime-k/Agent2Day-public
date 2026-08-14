import type { Metadata } from "next";

import { safePublicContentUrl } from "../content-url";
import { getRobotsPolicy } from "../config/robots";
import {
  CANONICAL_SITE_URL,
  DEFAULT_LOCALE,
  SITE_NAME,
} from "../config/site";
import type { HomepageData, HomepageFeedData } from "../server/homepage";
import type { HomepageParams } from "../server/homepage-params";
import { buildCanonicalUrl } from "../server/homepage-params";

export const HOMEPAGE_TITLE = `ข่าว AI และเทคโนโลยีสำหรับผู้อ่านไทย | ${SITE_NAME}`;
export const HOMEPAGE_DESCRIPTION =
  "ติดตามข่าว AI และเทคโนโลยีล่าสุด พร้อมบทวิเคราะห์ Deep Dive ที่อธิบายบริบทและผลกระทบสำหรับผู้อ่านไทย";

/** Derive a page title from normalized params. */
function buildFeedTitle(params: HomepageParams, data: HomepageFeedData): string {
  if (params.search) return `ค้นหา "${params.search}" — ${SITE_NAME}`;
  if (params.category) {
    const cat = data.categories.find((c) => c.slug === params.category);
    if (cat) return `${cat.name} — ${SITE_NAME}`;
    return `หมวด: ${params.category} — ${SITE_NAME}`;
  }
  if (params.tag) return `แท็ก: ${params.tag} — ${SITE_NAME}`;
  if (params.page > 1) return `หน้า ${params.page} — ข่าว AI และเทคโนโลยี | ${SITE_NAME}`;
  return HOMEPAGE_TITLE;
}

/**
 * Canonical/robots rules (P7 UI Recovery):
 *
 * | View                  | Canonical                            | Robots          |
 * |-----------------------|--------------------------------------|-----------------|
 * | Homepage (page 1)     | https://…/                           | env policy      |
 * | Pagination (page 2+)  | https://…/?page=N                    | env policy      |
 * | Search                | self (/?search=X)                    | noindex, follow |
 * | Category              | self (/?category=X[&page=N])         | env policy      |
 * | Tag                   | self (/?tag=X[&page=N])              | env policy      |
 *
 * Global env override: PUBLIC_WEB_INDEXING_ENABLED=false → noindex always.
 */
function buildFeedRobots(params: HomepageParams): Metadata["robots"] {
  // Search pages: noindex regardless of environment
  if (params.search) {
    return { index: false, follow: true };
  }
  // All other views: respect environment policy
  return getRobotsPolicy();
}

/** Build Next.js Metadata for the new paginated homepage feed (P7 UI Recovery). */
export function buildHomepageFeedMetadata(
  data: HomepageFeedData,
  params: HomepageParams,
): Metadata {
  const canonicalUrl = buildCanonicalUrl(CANONICAL_SITE_URL, params);
  const title = buildFeedTitle(params, data);

  const heroImage = data.hero?.imageUrl ?? data.articles[0]?.imageUrl ?? null;
  const safeImage = safePublicContentUrl(heroImage);
  const image = safeImage
    ? new URL(safeImage, CANONICAL_SITE_URL).toString()
    : new URL("/logo.png", CANONICAL_SITE_URL).toString();

  return {
    title: { absolute: title },
    description: HOMEPAGE_DESCRIPTION,
    alternates: { canonical: canonicalUrl },
    robots: buildFeedRobots(params),
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: DEFAULT_LOCALE,
      title,
      description: HOMEPAGE_DESCRIPTION,
      url: canonicalUrl,
      images: [{ url: image, alt: data.hero?.title ?? SITE_NAME }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: HOMEPAGE_DESCRIPTION,
      images: [image],
    },
  };
}

/** Legacy builder — kept for backward compatibility with existing tests. */
export function buildHomepageMetadata(data: HomepageData): Metadata {
  const homeUrl = new URL("/", CANONICAL_SITE_URL).toString();
  const safeImage = safePublicContentUrl(data.hero?.imageUrl);
  const image = safeImage
    ? new URL(safeImage, CANONICAL_SITE_URL).toString()
    : new URL("/logo.png", CANONICAL_SITE_URL).toString();
  return {
    title: { absolute: HOMEPAGE_TITLE },
    description: HOMEPAGE_DESCRIPTION,
    alternates: { canonical: homeUrl },
    robots: getRobotsPolicy(),
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: DEFAULT_LOCALE,
      title: HOMEPAGE_TITLE,
      description: HOMEPAGE_DESCRIPTION,
      url: homeUrl,
      images: [{ url: image, alt: data.hero?.title ?? SITE_NAME }],
    },
    twitter: {
      card: "summary_large_image",
      title: HOMEPAGE_TITLE,
      description: HOMEPAGE_DESCRIPTION,
      images: [image],
    },
  };
}

export function buildHomepageErrorMetadata(): Metadata {
  return {
    title: { absolute: `ไม่สามารถโหลดหน้าแรก | ${SITE_NAME}` },
    robots: {
      index: false,
      follow: false,
      nocache: true,
      googleBot: { index: false, follow: false, noimageindex: true },
    },
  };
}
