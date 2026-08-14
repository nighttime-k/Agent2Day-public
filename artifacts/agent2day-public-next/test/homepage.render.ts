import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PublicArticleDto } from "@workspace/api-zod";

import { HomepageContent } from "../src/components/homepage-content";
import type { HomepageFeedData } from "../src/lib/server/homepage";
import type { HomepageParams } from "../src/lib/server/homepage-params";

// ─── Fixtures ──────────────────────────────────────────────────────────────

function article(id: string, contentType: PublicArticleDto["contentType"] = "news"): PublicArticleDto {
  return {
    id,
    slug: `${contentType}-${id}`,
    title: `Visible ${id}`,
    seoTitle: null,
    summary: `Summary ${id}`,
    metaDescription: null,
    content: "INTERNAL-DTO-BODY-MARKER",
    contentType,
    contentFormat: contentType === "deep_dive" ? "markdown" : "plain",
    authorName: "Agent2Day Editorial Team",
    imageUrl: id === "unsafe" ? "javascript:alert(1)" : "/logo.png",
    audioUrl: null,
    sourceUrl: null,
    sourceTitle: null,
    publishedAt: "2026-07-17T12:00:00.000Z",
    updatedAt: null,
    estimatedReadMinutes: 3,
    category: { id: "ai", name: "AI", slug: "ai" },
    tags: [{ name: "AI", slug: "ai" }],
  };
}

const baseParams: HomepageParams = { category: null, tag: null, search: null, page: 1 };

function makeData(overrides: Partial<HomepageFeedData> = {}): HomepageFeedData {
  return {
    hero: article("hero"),
    articles: [article("latest"), article("unsafe")],
    deepDives: [article("deep", "deep_dive")],
    categories: [{ id: "ai", name: "ปัญญาประดิษฐ์", slug: "ai", description: "", articleCount: 3 }],
    total: 12,
    page: 1,
    totalPages: 1,
    isFiltered: false,
    notices: [],
    ...overrides,
  };
}

function render(data: HomepageFeedData | null, params: HomepageParams = baseParams): string {
  return renderToStaticMarkup(createElement(HomepageContent, { data, params }));
}

// ─── Tests ─────────────────────────────────────────────────────────────────

test("renders masthead h1 and trust strip", () => {
  const html = render(makeData());
  assert.match(html, /ทันข่าว ทันโลก AI/);
  assert.match(html, /สรุปจากแหล่งข่าวต่างประเทศ/);
});

test("renders search form with correct action, method, and name", () => {
  const html = render(makeData());
  assert.match(html, /action="\/"/);
  assert.match(html, /method="get"/);
  assert.match(html, /name="search"/);
  assert.match(html, /role="search"/);
});

test("hero renders on page 1 with no filter", () => {
  const html = render(makeData());
  assert.match(html, /Visible hero/);
  assert.match(html, /hv2-hero/);
  assert.match(html, /เรื่องสำคัญวันนี้/);
});

test("hero does NOT render on page 2", () => {
  const data = makeData({ hero: null, isFiltered: false });
  const html = render(data, { ...baseParams, page: 2 });
  assert.doesNotMatch(html, /เรื่องสำคัญวันนี้/);
  assert.doesNotMatch(html, /hv2-hero/);
});

test("hero does NOT render when filtered", () => {
  const data = makeData({ hero: null, isFiltered: true });
  const html = render(data, { ...baseParams, search: "OpenAI" });
  assert.doesNotMatch(html, /เรื่องสำคัญวันนี้/);
});

test("hero article not duplicated in feed list", () => {
  const data = makeData();
  const html = render(data);
  // Hero title appears in hero section (heading + image alt + CTA link text) but NOT in feed
  const heroCount = (html.match(/Visible hero/g) ?? []).length;
  assert.ok(heroCount <= 3, `Hero title appears too many times: ${heroCount}`);
  // Feed contains latest, not hero
  assert.match(html, /Visible latest/);
  assert.doesNotMatch(html, /<ol[\s\S]*?Visible hero[\s\S]*?<\/ol>/);
});

test("renders category link hrefs with /?category= pattern", () => {
  const html = render(makeData());
  // Match href="/?category=ai" (literal question mark)
  assert.match(html, /href="\/\?category=ai"/);
});

test("renders tag link hrefs with /?tag= pattern", () => {
  // Tags are derived from article.tags in the component — ensure tag cloud renders
  const data = makeData({
    articles: [{ ...article("a"), tags: [{ name: "AI", slug: "ai" }] }],
  });
  const html = render(data);
  // Match href="/?tag=ai" (literal question mark)
  assert.match(html, /href="\/\?tag=ai"/);
});

test("renders category filter sidebar", () => {
  const html = render(makeData());
  assert.match(html, /หมวดข่าว/);
  assert.match(html, /ปัญญาประดิษฐ์/);
});

test("renders Deep Dive widget", () => {
  const html = render(makeData());
  assert.match(html, /Agent2Day Original/);
  assert.match(html, /Visible deep/);
  assert.match(html, /href="\/deep-dive"/);
});

test("pagination renders when totalPages > 1", () => {
  const data = makeData({ total: 24, totalPages: 2 });
  const html = render(data);
  assert.match(html, /หน้า 1 จาก 2/);
  assert.match(html, /ถัดไป/);
});

test("pagination prev is disabled on page 1", () => {
  const data = makeData({ total: 24, totalPages: 2 });
  const html = render(data);
  assert.match(html, /aria-disabled="true".*ก่อนหน้า|ก่อนหน้า.*aria-disabled="true"/);
});

test("pagination href includes existing filters", () => {
  const data = makeData({ hero: null, isFiltered: true, total: 24, totalPages: 2 });
  const html = render(data, { ...baseParams, category: "ai-news", page: 1 });
  // Next page link should preserve category filter
  assert.match(html, /category=ai-news.*page=2|page=2.*category=ai-news/);
});

test("empty state renders when articles is empty", () => {
  const data = makeData({ hero: null, articles: [], isFiltered: true });
  const html = render(data, { ...baseParams, search: "unknownquery" });
  assert.match(html, /ไม่พบบทความที่ตรงกับเงื่อนไข/);
});

test("empty state for unfiltered renders no-articles message", () => {
  const data = makeData({ hero: null, articles: [], isFiltered: false });
  const html = render(data);
  assert.match(html, /ยังไม่มีบทความที่เผยแพร่/);
});

test("error state renders when data is null", () => {
  const html = render(null);
  assert.match(html, /โหลดข่าวไม่สำเร็จ/);
});

test("unsafe image URLs are rejected", () => {
  const html = render(makeData());
  assert.doesNotMatch(html, /javascript:alert/);
});

test("INTERNAL body content does not leak into rendered HTML", () => {
  const html = render(makeData());
  assert.doesNotMatch(html, /INTERNAL-DTO-BODY-MARKER/);
});

test("JSON-LD scripts present: WebSite, Organization, ItemList", () => {
  const html = render(makeData());
  assert.match(html, /WebSite/);
  assert.match(html, /Organization/);
  assert.match(html, /ItemList/);
});

test("article links use correct canonical paths", () => {
  const html = render(makeData());
  assert.match(html, /href="\/article\/news-latest"/);
  assert.match(html, /href="\/deep-dive\/deep_dive-deep"/);
});

test("no internal admin/category/tag API links in rendered output", () => {
  const html = render(makeData());
  assert.doesNotMatch(html, /href="\/(?:admin|author|api)\//);
});

test("filter banner shown when tag filter is active", () => {
  const data = makeData({ hero: null, isFiltered: true });
  const html = render(data, { ...baseParams, tag: "security" });
  assert.match(html, /กำลังดูแท็ก: security/);
});

test("filter banner shown when category filter is active", () => {
  const data = makeData({ hero: null, isFiltered: true });
  const html = render(data, { ...baseParams, category: "ai-news" });
  assert.match(html, /กำลังดูหมวด: ai-news/);
});

test("filter banner shown when search filter is active", () => {
  const data = makeData({ hero: null, isFiltered: true });
  const html = render(data, { ...baseParams, search: "OpenAI" });
  assert.match(html, /hv2-filter-banner/);
  assert.match(html, /กำลังค้นหา: OpenAI/);
  assert.match(html, /hv2-filter-banner-clear[^>]*href="\/"|href="\/"[^>]*hv2-filter-banner-clear/);
});

test("filter banner is not shown on the unfiltered homepage", () => {
  const html = render(makeData());
  assert.doesNotMatch(html, /hv2-filter-banner/);
});

test("notices render when present", () => {
  const data = makeData({ notices: ["ข่าวล่าสุด: ยังไม่มีข่าวเผยแพร่"] });
  const html = render(data);
  assert.match(html, /ยังไม่มีข่าวเผยแพร่/);
});
