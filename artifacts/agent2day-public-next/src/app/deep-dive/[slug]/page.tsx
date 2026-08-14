import type { Metadata } from "next";

import { ArticlePage } from "../../../components/article-page";
import { loadCanonicalDeepDive } from "../../../lib/server/route-content";
import { buildArticleRouteMetadata } from "../../../lib/seo/article-metadata";

interface DeepDiveRouteProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: DeepDiveRouteProps): Promise<Metadata> {
  const { slug } = await params;
  return buildArticleRouteMetadata(loadCanonicalDeepDive(slug));
}

export default async function DeepDiveDetailRoute({ params }: DeepDiveRouteProps) {
  const { slug } = await params;
  return <ArticlePage article={await loadCanonicalDeepDive(slug)} />;
}
