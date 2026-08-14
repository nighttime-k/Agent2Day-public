import type { Metadata } from "next";

import { ArticlePage } from "../../../components/article-page";
import { loadCanonicalNewsArticle } from "../../../lib/server/route-content";
import { buildArticleRouteMetadata } from "../../../lib/seo/article-metadata";

interface ArticleRouteProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: ArticleRouteProps): Promise<Metadata> {
  const { slug } = await params;
  return buildArticleRouteMetadata(loadCanonicalNewsArticle(slug));
}

export default async function NewsArticleRoute({ params }: ArticleRouteProps) {
  const { slug } = await params;
  return <ArticlePage article={await loadCanonicalNewsArticle(slug)} />;
}
