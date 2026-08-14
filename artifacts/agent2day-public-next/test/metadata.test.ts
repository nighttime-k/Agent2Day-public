import assert from "node:assert/strict";
import test from "node:test";
import type { PublicArticleDto } from "@workspace/api-zod";

import { CANONICAL_SITE_URL, SITE_NAME } from "../src/lib/config/site";
import { buildArticleMetadata } from "../src/lib/seo/article-metadata";
import { buildArticleBreadcrumbJsonLd, buildArticleJsonLd, serializeJsonLd } from "../src/lib/seo/json-ld";
import { buildHomepageJsonLd, buildHomepageFeedJsonLd } from "../src/lib/seo/homepage-json-ld";
import {
  buildHomepageMetadata,
  buildHomepageFeedMetadata,
  HOMEPAGE_DESCRIPTION,
  HOMEPAGE_TITLE,
} from "../src/lib/seo/homepage-metadata";
import { buildSiteMetadata, withSiteName } from "../src/lib/seo/site-metadata";
import type { HomepageData, HomepageFeedData } from "../src/lib/server/homepage";


const article: PublicArticleDto = {
  id: "article-1",
  slug: "metadata-test",
  title: "Visible title",
  seoTitle: "SEO title | Agent2Day",
  summary: "Summary",
  metaDescription: "Deterministic description",
  content: "Body",
  contentType: "news",
  contentFormat: "plain",
  authorName: "Agent2Day Editorial Team",
  imageUrl: "/logo.png",
  audioUrl: null,
  sourceUrl: null,
  sourceTitle: null,
  publishedAt: "2026-07-01T00:00:00.000Z",
  updatedAt: "2026-07-02T00:00:00.000Z",
  estimatedReadMinutes: 2,
  category: { id: "cat-1", name: "AI", slug: "ai" },
  tags: [{ name: "AI", slug: "ai" }],
};

const homepageData: HomepageData = {
  hero: article,
  latestNews: [{ ...article, id: "article-2", slug: "metadata-latest", title: "Latest title" }],
  deepDives: [{ ...article, id: "deep-1", slug: "metadata-deep", title: "Deep title", contentType: "deep_dive", contentFormat: "markdown" }],
  categories: [],
  notices: [],
};

test("site metadata uses the fixed canonical production origin", () => {
  const metadata = buildSiteMetadata();
  assert.equal(new URL(String(metadata.metadataBase)).origin, CANONICAL_SITE_URL);
  assert.equal(metadata.description?.length ? true : false, true);
  assert.equal(metadata.openGraph && "locale" in metadata.openGraph ? metadata.openGraph.locale : null, "th_TH");
});

test("article metadata has deterministic canonical, description, and a single brand suffix", () => {
  const metadata = buildArticleMetadata(article);
  assert.deepEqual(metadata.title, { absolute: "SEO title | Agent2Day" });
  assert.equal(metadata.description, "Deterministic description");
  assert.equal(metadata.alternates?.canonical, `${CANONICAL_SITE_URL}/article/metadata-test`);
  assert.equal(withSiteName(`${SITE_NAME} | ${SITE_NAME}`), SITE_NAME);
});

test("homepage metadata has Thai title, description, canonical root, Open Graph, and Twitter", () => {
  const metadata = buildHomepageMetadata(homepageData);
  assert.deepEqual(metadata.title, { absolute: HOMEPAGE_TITLE });
  assert.equal(metadata.description, HOMEPAGE_DESCRIPTION);
  assert.equal(metadata.alternates?.canonical, `${CANONICAL_SITE_URL}/`);
  assert.equal(HOMEPAGE_TITLE.match(/Agent2Day/g)?.length, 1);
  assert.equal(metadata.openGraph && "url" in metadata.openGraph ? metadata.openGraph.url : null, `${CANONICAL_SITE_URL}/`);
  assert.equal(metadata.twitter && "card" in metadata.twitter ? metadata.twitter.card : null, "summary_large_image");
});

test("homepage JSON-LD exposes canonical Website, Organization, and a deduplicated ItemList", () => {
  const duplicated: HomepageData = { ...homepageData, latestNews: [article, ...homepageData.latestNews] };
  const jsonLd = buildHomepageJsonLd(duplicated);
  assert.equal(jsonLd.website["@type"], "WebSite");
  assert.equal(jsonLd.website.url, `${CANONICAL_SITE_URL}/`);
  assert.equal(jsonLd.organization["@type"], "Organization");
  assert.equal(jsonLd.itemList["@type"], "ItemList");
  assert.equal(jsonLd.itemList.numberOfItems, 3);
  assert.deepEqual(jsonLd.itemList.itemListElement.map((entry) => entry.position), [1, 2, 3]);
  assert.deepEqual(
    jsonLd.itemList.itemListElement.map((entry) => entry.item.url),
    [
      `${CANONICAL_SITE_URL}/article/metadata-test`,
      `${CANONICAL_SITE_URL}/article/metadata-latest`,
      `${CANONICAL_SITE_URL}/deep-dive/metadata-deep`,
    ],
  );
  assert.equal("potentialAction" in jsonLd.website, false);
});

test("homepage JSON-LD omits unsafe images and remains script-safe", () => {
  const unsafe = buildHomepageJsonLd({
    ...homepageData,
    hero: { ...article, imageUrl: "https://user:secret@example.test/private.png", title: "</script><b>unsafe</b>" },
  });
  assert.equal(unsafe.itemList.itemListElement[0]?.item.image, undefined);
  const serialized = serializeJsonLd(unsafe.itemList);
  assert.doesNotMatch(serialized, /<\/script>/);
  assert.match(serialized, /\\u003c\/script\\u003e/);
});

test("article metadata rejects invalid canonical slugs and unsafe images", () => {
  assert.throws(() => buildArticleMetadata({ ...article, slug: "bad/slug" }), /validated canonical slug/);
  const metadata = buildArticleMetadata({ ...article, imageUrl: "javascript:alert(1)" });
  assert.equal(metadata.openGraph && "images" in metadata.openGraph ? metadata.openGraph.images : undefined, undefined);
  const credentialImage = buildArticleMetadata({ ...article, imageUrl: "https://user:password@example.com/private.png" });
  assert.equal(credentialImage.openGraph && "images" in credentialImage.openGraph ? credentialImage.openGraph.images : undefined, undefined);
});

test("JSON-LD serialization escapes script-breaking HTML characters", () => {
  const jsonLd = buildArticleJsonLd({ ...article, title: "</script><b>unsafe & title</b>" });
  const serialized = serializeJsonLd(jsonLd);
  assert.equal(serialized.includes("</script>"), false);
  assert.match(serialized, /\\u003c\/script\\u003e/);
  assert.match(serialized, /\\u0026/);
});

test("article JSON-LD uses Organization for editorial and Person for a named author", () => {
  const editorial = buildArticleJsonLd(article);
  const named = buildArticleJsonLd({ ...article, authorName: "Jane Reporter" });

  assert.deepEqual(editorial.author, {
    "@type": "Organization",
    name: "Agent2Day Editorial Team",
  });
  assert.deepEqual(named.author, { "@type": "Person", name: "Jane Reporter" });
});

test("article JSON-LD includes canonical publisher, logo, image, and source semantics", () => {
  const jsonLd = buildArticleJsonLd({
    ...article,
    imageUrl: "/article-image.jpg",
    sourceUrl: "https://source.example/report",
    sourceTitle: "Source report",
  });

  assert.deepEqual(jsonLd.publisher, {
    "@type": "Organization",
    name: SITE_NAME,
    url: CANONICAL_SITE_URL,
    logo: { "@type": "ImageObject", url: `${CANONICAL_SITE_URL}/logo.png` },
  });
  assert.deepEqual(jsonLd.image, {
    "@type": "ImageObject",
    url: `${CANONICAL_SITE_URL}/article-image.jpg`,
  });
  assert.deepEqual(jsonLd.citation, {
    "@type": "CreativeWork",
    name: "Source report",
    url: "https://source.example/report",
  });
  assert.deepEqual(jsonLd.isBasedOn, jsonLd.citation);
  assert.deepEqual(jsonLd.mainEntityOfPage, {
    "@type": "WebPage",
    "@id": `${CANONICAL_SITE_URL}/article/metadata-test`,
  });
  assert.equal(jsonLd.articleSection, "AI");
  assert.deepEqual(jsonLd.keywords, ["AI"]);
  assert.deepEqual(jsonLd.about, [{ "@type": "Thing", name: "AI" }]);
  assert.equal(jsonLd.timeRequired, "PT2M");
});

test("article JSON-LD omits unsafe or credential-bearing image and source URLs", () => {
  for (const unsafe of [
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "not a URL",
    "https://user:password@example.com/private",
  ]) {
    const jsonLd = buildArticleJsonLd({
      ...article,
      imageUrl: unsafe,
      sourceUrl: unsafe,
      sourceTitle: "Unsafe source",
    });
    assert.equal(jsonLd.image, undefined);
    assert.equal(jsonLd.citation, undefined);
    assert.equal(jsonLd.isBasedOn, undefined);
  }
});

test("article JSON-LD type follows news versus deep-dive content type", () => {
  assert.equal(buildArticleJsonLd(article)["@type"], "NewsArticle");
  assert.equal(buildArticleJsonLd({ ...article, contentType: "deep_dive" })["@type"], "Article");
});

test("breadcrumbs use canonical News and Deep Dive hierarchies", () => {
  const news = buildArticleBreadcrumbJsonLd(article) as { itemListElement: Array<{ name: string; item: string }> };
  const deep = buildArticleBreadcrumbJsonLd({ ...article, contentType: "deep_dive" }) as typeof news;
  assert.deepEqual(news.itemListElement.map((item) => item.name), ["หน้าแรก", article.title]);
  assert.deepEqual(deep.itemListElement.map((item) => item.name), ["หน้าแรก", "Deep Dive", article.title]);
  assert.equal(news.itemListElement.at(-1)?.item, `${CANONICAL_SITE_URL}/article/metadata-test`);
  assert.equal(deep.itemListElement.at(-1)?.item, `${CANONICAL_SITE_URL}/deep-dive/metadata-test`);
});

// ─── P7 Feed Metadata ─────────────────────────────────────────────────────

const feedArticle = { ...article, id: "feed-1", slug: "metadata-feed" };
const feedArticleDeep = { ...article, id: "feed-deep", slug: "metadata-feed-deep", contentType: "deep_dive" as const, contentFormat: "markdown" as const };

const feedData: HomepageFeedData = {
  hero: article,
  articles: [feedArticle],
  deepDives: [feedArticleDeep],
  categories: [{ id: "cat-1", name: "AI", slug: "ai", description: "", articleCount: 5 }],
  total: 12,
  page: 1,
  totalPages: 1,
  isFiltered: false,
  notices: [],
};

test("P7 feed metadata page 1 has canonical root '/'", () => {
  const metadata = buildHomepageFeedMetadata(feedData, { category: null, tag: null, search: null, page: 1 });
  assert.equal(metadata.alternates?.canonical, `${CANONICAL_SITE_URL}/`);
  assert.deepEqual(metadata.title, { absolute: HOMEPAGE_TITLE });
});

test("P7 feed metadata page 2 includes ?page=2 in canonical", () => {
  const metadata = buildHomepageFeedMetadata(
    { ...feedData, page: 2 },
    { category: null, tag: null, search: null, page: 2 },
  );
  assert.equal(metadata.alternates?.canonical, `${CANONICAL_SITE_URL}/?page=2`);
  assert.match(String(typeof metadata.title === "object" && metadata.title && "absolute" in metadata.title ? metadata.title.absolute : ""), /หน้า 2/);
});

test("P7 feed metadata search view is noindex, follow", () => {
  const metadata = buildHomepageFeedMetadata(
    { ...feedData, hero: null, isFiltered: true },
    { category: null, tag: null, search: "OpenAI", page: 1 },
  );
  const robots = metadata.robots as { index?: boolean; follow?: boolean } | undefined;
  assert.equal(robots?.index, false);
  assert.equal(robots?.follow, true);
  assert.match(String(typeof metadata.title === "object" && metadata.title && "absolute" in metadata.title ? metadata.title.absolute : ""), /OpenAI/);
});

test("P7 feed metadata category view canonical uses ?category= param", () => {
  const metadata = buildHomepageFeedMetadata(
    { ...feedData, hero: null, isFiltered: true },
    { category: "ai", tag: null, search: null, page: 1 },
  );
  assert.equal(metadata.alternates?.canonical, `${CANONICAL_SITE_URL}/?category=ai`);
});

test("P7 feed metadata tag view canonical uses ?tag= param", () => {
  const metadata = buildHomepageFeedMetadata(
    { ...feedData, hero: null, isFiltered: true },
    { category: null, tag: "security", search: null, page: 1 },
  );
  assert.equal(metadata.alternates?.canonical, `${CANONICAL_SITE_URL}/?tag=security`);
});

test("P7 feed metadata canonical param order: category → tag → search → page", () => {
  const metadata = buildHomepageFeedMetadata(
    { ...feedData, page: 3 },
    { category: "ai", tag: "ml", search: null, page: 3 },
  );
  const canonical = String(metadata.alternates?.canonical ?? "");
  const catPos = canonical.indexOf("category=");
  const tagPos = canonical.indexOf("tag=");
  const pagePos = canonical.indexOf("page=");
  assert.ok(catPos < tagPos, "category before tag");
  assert.ok(tagPos < pagePos, "tag before page");
});

test("P7 feed metadata page=1 not included in canonical URL", () => {
  const metadata = buildHomepageFeedMetadata(feedData, { category: "ai", tag: null, search: null, page: 1 });
  assert.doesNotMatch(String(metadata.alternates?.canonical ?? ""), /page=1/);
});

// ─── P7 Feed JSON-LD ─────────────────────────────────────────────────────

test("P7 buildHomepageFeedJsonLd ItemList matches visible articles (hero + feed)", () => {
  const jsonLd = buildHomepageFeedJsonLd(feedData);
  assert.equal(jsonLd.website["@type"], "WebSite");
  assert.equal(jsonLd.organization["@type"], "Organization");
  assert.equal(jsonLd.itemList["@type"], "ItemList");
  // Hero (article) + feedArticle = 2 items
  assert.equal(jsonLd.itemList.numberOfItems, 2);
  assert.deepEqual(
    jsonLd.itemList.itemListElement.map((e) => e.item.url),
    [
      `${CANONICAL_SITE_URL}/article/metadata-test`,
      `${CANONICAL_SITE_URL}/article/metadata-feed`,
    ],
  );
});

test("P7 buildHomepageFeedJsonLd with no hero: ItemList contains only feed articles", () => {
  const noHero: HomepageFeedData = { ...feedData, hero: null };
  const jsonLd = buildHomepageFeedJsonLd(noHero);
  assert.equal(jsonLd.itemList.numberOfItems, 1);
  assert.equal(jsonLd.itemList.itemListElement[0]?.item.url, `${CANONICAL_SITE_URL}/article/metadata-feed`);
});

test("P7 buildHomepageFeedJsonLd deduplicates articles", () => {
  const duplicated: HomepageFeedData = { ...feedData, articles: [feedArticle, feedArticle] };
  const jsonLd = buildHomepageFeedJsonLd(duplicated);
  // hero + feedArticle (deduplicated)
  assert.equal(jsonLd.itemList.numberOfItems, 2);
});

test("P7 buildHomepageFeedJsonLd positions are sequential from 1", () => {
  const jsonLd = buildHomepageFeedJsonLd(feedData);
  assert.deepEqual(jsonLd.itemList.itemListElement.map((e) => e.position), [1, 2]);
});

test("legacy buildHomepageJsonLd still works with HomepageData (backward compat)", () => {
  const jsonLd = buildHomepageJsonLd({
    hero: article,
    latestNews: [feedArticle],
    deepDives: [feedArticleDeep],
    categories: [],
    notices: [],
  });
  assert.equal(jsonLd.itemList.numberOfItems, 3);
});
