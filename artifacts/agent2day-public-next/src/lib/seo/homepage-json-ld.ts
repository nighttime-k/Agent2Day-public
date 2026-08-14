import type { PublicArticleDto } from "@workspace/api-zod";
import { getCanonicalArticlePath } from "@workspace/article-presentation";

import { safePublicContentUrl } from "../content-url";
import { CANONICAL_SITE_URL, SITE_NAME } from "../config/site";
import type { HomepageData, HomepageFeedData } from "../server/homepage";

const HOME_URL = new URL("/", CANONICAL_SITE_URL).toString();
const ORGANIZATION_ID = `${HOME_URL}#organization`;
const WEBSITE_ID = `${HOME_URL}#website`;

function safeAbsoluteImage(value: unknown): string | null {
  const safe = safePublicContentUrl(value);
  if (!safe) return null;
  const url = new URL(safe, CANONICAL_SITE_URL);
  return url.username || url.password ? null : url.toString();
}

function deduplicateByCanonical(articles: PublicArticleDto[]): PublicArticleDto[] {
  const seen = new Set<string>();
  return articles.filter((article) => {
    const canonicalPath = getCanonicalArticlePath(article);
    if (!canonicalPath || seen.has(canonicalPath)) return false;
    seen.add(canonicalPath);
    return true;
  });
}

function buildSharedJsonLd() {
  return {
    website: {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": WEBSITE_ID,
      name: SITE_NAME,
      url: HOME_URL,
      inLanguage: "th",
      publisher: { "@id": ORGANIZATION_ID },
    },
    organization: {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: SITE_NAME,
      url: HOME_URL,
      logo: {
        "@type": "ImageObject",
        url: new URL("/logo.png", CANONICAL_SITE_URL).toString(),
      },
    },
  };
}

function buildItemList(articles: PublicArticleDto[]) {
  const items = deduplicateByCanonical(articles);
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${HOME_URL}#editorial-list`,
    name: "ข่าวล่าสุดและบทวิเคราะห์จาก Agent2Day",
    numberOfItems: items.length,
    itemListElement: items.map((article, index) => {
      const canonicalPath = getCanonicalArticlePath(article)!;
      const image = safeAbsoluteImage(article.imageUrl);
      return {
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": article.contentType === "deep_dive" ? "Article" : "NewsArticle",
          name: article.title,
          url: new URL(canonicalPath, CANONICAL_SITE_URL).toString(),
          inLanguage: "th",
          datePublished: article.publishedAt ?? undefined,
          image: image ?? undefined,
        },
      };
    }),
  };
}

/**
 * Build JSON-LD for the new paginated feed homepage (P7 UI Recovery).
 *
 * ItemList is populated from the **visible** articles (hero + feed) to match
 * what is actually rendered on the page.
 */
export function buildHomepageFeedJsonLd(data: HomepageFeedData) {
  const visibleArticles = [
    ...(data.hero ? [data.hero] : []),
    ...data.articles,
  ];
  return {
    ...buildSharedJsonLd(),
    itemList: buildItemList(visibleArticles),
  };
}

/**
 * Legacy builder — kept for backward compatibility with existing tests.
 * Uses `hero + latestNews + deepDives` from `HomepageData`.
 */
export function buildHomepageJsonLd(data: HomepageData) {
  const legacyArticles = [
    ...(data.hero ? [data.hero] : []),
    ...data.latestNews,
    ...data.deepDives,
  ];
  return {
    ...buildSharedJsonLd(),
    itemList: buildItemList(legacyArticles),
  };
}
