import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { HomepageContent } from "../components/homepage-content";
import { buildHomepageFeedMetadata, buildHomepageErrorMetadata } from "../lib/seo/homepage-metadata";
import { normalizeHomepageSearchParams } from "../lib/server/homepage-params";
import {
  getHomepageFeedData,
  loadHomepageFeedPageData,
} from "../lib/server/homepage";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(props: { searchParams: SearchParams }): Promise<Metadata> {
  try {
    const raw = await props.searchParams;
    const params = normalizeHomepageSearchParams(raw);
    const data = await getHomepageFeedData(params);
    return buildHomepageFeedMetadata(data, params);
  } catch {
    return buildHomepageErrorMetadata();
  }
}

export default async function Homepage(props: { searchParams: SearchParams }) {
  const raw = await props.searchParams;
  const params = normalizeHomepageSearchParams(raw);

  const data = await loadHomepageFeedPageData({ params });
  if (!data) {
    return <HomepageContent data={null} params={params} />;
  }

  // Out-of-range page: return 404 only when results actually exist
  if (params.page > data.totalPages && data.totalPages > 0) {
    notFound();
  }

  return <HomepageContent data={data} params={params} />;
}
