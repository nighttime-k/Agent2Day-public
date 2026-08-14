import type { Metadata } from "next";
import { selectArticlePresentation } from "@workspace/article-presentation";
import type { PublicArticleDto } from "@workspace/api-zod";

import { CANONICAL_SITE_URL, DEFAULT_LOCALE, SITE_NAME } from "../config/site";
import { safePublicContentUrl } from "../content-url";
import { getRobotsPolicy } from "../config/robots";
import { PublicDataError } from "../server/errors";
import { withSiteName } from "./site-metadata";

export function buildArticleMetadata(article: PublicArticleDto): Metadata {
  const presentation = selectArticlePresentation(article);
  if (!presentation.canonicalPath) {
    throw new Error("Cannot build article metadata without a validated canonical slug");
  }

  const safeImage = safePublicContentUrl(article.imageUrl);
  const image = safeImage ? new URL(safeImage, CANONICAL_SITE_URL).toString() : null;
  const title = withSiteName(presentation.metadataTitle);
  const canonical = new URL(presentation.canonicalPath, CANONICAL_SITE_URL).toString();

  return {
    title: { absolute: title },
    description: presentation.metadataDescription,
    alternates: { canonical },
    authors: [{ name: presentation.authorName }],
    robots: getRobotsPolicy(),
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      locale: DEFAULT_LOCALE,
      title,
      description: presentation.metadataDescription,
      url: canonical,
      publishedTime: presentation.publishedAt ?? undefined,
      modifiedTime: presentation.modifiedAt ?? undefined,
      authors: [presentation.authorName],
      tags: presentation.tags,
      images: image ? [{ url: image, alt: presentation.visibleTitle }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description: presentation.metadataDescription,
      images: image ? [image] : undefined,
    },
  };
}

export async function buildArticleRouteMetadata(articlePromise: Promise<PublicArticleDto>): Promise<Metadata> {
  try {
    return buildArticleMetadata(await articlePromise);
  } catch (error) {
    if (error instanceof PublicDataError && !["not_found", "wrong_content_type"].includes(error.category)) {
      return {
        title: { absolute: `ไม่สามารถโหลดเนื้อหา | ${SITE_NAME}` },
        robots: {
          index: false,
          follow: false,
          nocache: true,
          googleBot: { index: false, follow: false, noimageindex: true },
        },
      };
    }
    throw error;
  }
}
