import {
  EDITORIAL_AUTHOR_NAME,
  safeContentUrl,
  selectArticlePresentation,
} from "@workspace/article-presentation";
import type { PublicArticleDto } from "@workspace/api-zod";

import { CANONICAL_SITE_URL, SITE_NAME } from "../config/site";

const CANONICAL_LOGO_URL = new URL("/logo.png", CANONICAL_SITE_URL).toString();

function safeStructuredDataUrl(value: unknown): string | null {
  const safe = safeContentUrl(value, {
    baseOrigin: CANONICAL_SITE_URL,
    absolutizeRelative: true,
  });
  if (!safe) return null;

  const url = new URL(safe);
  return url.username || url.password ? null : url.toString();
}

export function buildArticleJsonLd(article: PublicArticleDto): Record<string, unknown> {
  const presentation = selectArticlePresentation(article);
  if (!presentation.canonicalPath) {
    throw new Error("Cannot build article JSON-LD without a validated canonical slug");
  }

  const canonical = new URL(presentation.canonicalPath, CANONICAL_SITE_URL).toString();
  const image = safeStructuredDataUrl(article.imageUrl);
  const sourceUrl = safeStructuredDataUrl(article.sourceUrl);
  const source = sourceUrl
    ? {
        "@type": "CreativeWork",
        name: article.sourceTitle?.trim() || sourceUrl,
        url: sourceUrl,
      }
    : undefined;
  const about = presentation.tags.map((name) => ({ "@type": "Thing", name }));

  return {
    "@context": "https://schema.org",
    "@type": presentation.contentType === "deep_dive" ? "Article" : "NewsArticle",
    headline: presentation.visibleTitle,
    description: presentation.metadataDescription,
    url: canonical,
    mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
    inLanguage: "th",
    datePublished: presentation.publishedAt ?? undefined,
    dateModified: presentation.modifiedAt ?? undefined,
    author: {
      "@type": presentation.authorName === EDITORIAL_AUTHOR_NAME ? "Organization" : "Person",
      name: presentation.authorName,
    },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: CANONICAL_SITE_URL,
      logo: { "@type": "ImageObject", url: CANONICAL_LOGO_URL },
    },
    image: image ? { "@type": "ImageObject", url: image } : undefined,
    articleSection: article.category?.name || undefined,
    keywords: presentation.tags.length > 0 ? presentation.tags : undefined,
    about: about.length > 0 ? about : undefined,
    timeRequired: article.estimatedReadMinutes ? `PT${article.estimatedReadMinutes}M` : undefined,
    citation: source,
    isBasedOn: source,
  };
}

export function buildArticleBreadcrumbJsonLd(article: PublicArticleDto): Record<string, unknown> {
  const presentation = selectArticlePresentation(article);
  if (!presentation.canonicalPath) {
    throw new Error("Cannot build article breadcrumbs without a validated canonical slug");
  }
  const items = [
    { name: "หน้าแรก", url: new URL("/", CANONICAL_SITE_URL).toString() },
    ...(presentation.contentType === "deep_dive"
      ? [{ name: "Deep Dive", url: new URL("/deep-dive", CANONICAL_SITE_URL).toString() }]
      : []),
    { name: presentation.visibleTitle, url: new URL(presentation.canonicalPath, CANONICAL_SITE_URL).toString() },
  ];

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/** Safe for insertion into a script element through dangerouslySetInnerHTML. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
