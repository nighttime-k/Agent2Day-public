import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { after, before, test } from "node:test";
import express from "express";
import { createSeoRouter, type SeoRepository } from "./seo";

const SITE_ORIGIN = "https://agent2day.thaiagentstudio.com";
const NOW = new Date("2026-07-15T12:00:00.000Z");
const FINAL_MARKER = "FINAL_PARAGRAPH_MARKER_101";
const DEEP_FINAL_MARKER = "DEEP_DIVE_FINAL_MARKER";

const USER_AGENTS = [
  {
    name: "Chrome desktop",
    value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    bot: false,
  },
  {
    name: "Googlebot Smartphone",
    value: "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    bot: true,
  },
  {
    name: "Google Inspection Tool",
    value: "Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)",
    bot: true,
  },
] as const;

interface FixtureArticle {
  id: string;
  slug?: string;
  title: string;
  seoTitle?: string;
  summary?: string;
  metaDescription?: string;
  content: string;
  contentType: "news" | "deep_dive";
  contentFormat: "plain" | "markdown";
  authorName?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  imageUrl?: string;
  status: string;
  publishedAt: string;
  updatedAt?: string;
  tags?: Array<{ name: string; slug: string }>;
}

const publishedNews: FixtureArticle = {
  id: "news-document-id",
  slug: "canonical-news",
  title: "Visible Fixture News Title",
  seoTitle: "SEO Fixture News Title",
  summary: "Visible fixture summary",
  metaDescription: "Fixture metadata description",
  content: Array.from({ length: 101 }, (_, index) =>
    index === 100 ? FINAL_MARKER : `Fixture paragraph ${index + 1}`,
  ).join("\n\n"),
  contentType: "news",
  contentFormat: "plain",
  authorName: "Fixture Reporter",
  sourceUrl: "https://source.example.com/original-news",
  sourceTitle: "Original News Source",
  imageUrl: "https://images.example.com/news.jpg",
  status: "published",
  publishedAt: "2026-07-15T09:00:00.000Z",
  updatedAt: "2026-07-15T10:00:00.000Z",
  tags: [{ name: "AI", slug: "ai" }],
};

const deepDive: FixtureArticle = {
  id: "deep-document-id",
  slug: "canonical-deep-dive",
  title: "Visible Deep Dive Title",
  seoTitle: "SEO Deep Dive Title",
  summary: "Deep Dive summary",
  metaDescription: "Deep Dive metadata description",
  content: [
    "## หัวข้อเชิงลึก",
    "",
    "- ประเด็นแรก",
    "- อ่าน [แหล่งอ้างอิง](https://source.example.com/deep-reference)",
    "",
    "![ภาพประกอบ](https://images.example.com/deep.png)",
    "",
    `ย่อหน้าปิดท้าย ${DEEP_FINAL_MARKER}`,
  ].join("\n"),
  contentType: "deep_dive",
  contentFormat: "markdown",
  authorName: "Deep Dive Author",
  sourceUrl: "https://source.example.com/deep-original",
  sourceTitle: "Deep Original Source",
  imageUrl: "https://images.example.com/deep-hero.jpg",
  status: "published",
  publishedAt: "2026-07-14T08:00:00.000Z",
  updatedAt: "2026-07-14T09:00:00.000Z",
};

function article(overrides: Partial<FixtureArticle> & Pick<FixtureArticle, "id" | "slug" | "title" | "status" | "publishedAt">): FixtureArticle {
  return {
    content: "Fixture body",
    contentType: "news",
    contentFormat: "plain",
    summary: "Fixture summary",
    ...overrides,
  };
}

const draft = article({ id: "draft-id", slug: "draft-news", title: "Draft", status: "draft", publishedAt: "2026-07-15T08:00:00.000Z" });
const deleted = article({ id: "deleted-id", slug: "deleted-news", title: "Deleted", status: "deleted", publishedAt: "2026-07-14T08:00:00.000Z" });
const future = article({ id: "future-id", slug: "future-news", title: "Future", status: "published", publishedAt: "2026-07-16T08:00:00.000Z" });
const recentNews = article({
  id: "recent-id",
  slug: "recent-news",
  title: "Recent & <News>",
  status: "published",
  publishedAt: "2026-07-15T11:59:59.999Z",
  updatedAt: "2026-07-15T11:59:59.999Z",
});
const oldNews = article({ id: "old-id", slug: "old-news", title: "Old News", status: "published", publishedAt: "2026-07-12T08:00:00.000Z" });
const noSlug = article({ id: "no-slug-id", slug: undefined, title: "No Slug", status: "published", publishedAt: "2026-07-15T07:00:00.000Z" });
const duplicateRecent = article({ id: "duplicate-id", slug: "recent-news", title: "Duplicate canonical URL", status: "published", publishedAt: "2026-07-15T11:58:00.000Z" });
const bulkRecentNews = Array.from({ length: 1_002 }, (_, index) => article({
  id: `bulk-id-${index}`,
  slug: `bulk-recent-${index}`,
  title: `Bulk Recent ${index}`,
  status: "published",
  publishedAt: new Date(NOW.getTime() - (index + 10) * 1_000).toISOString(),
}));

const allArticles: FixtureArticle[] = [
  draft,
  deleted,
  future,
  noSlug,
  deepDive,
  oldNews,
  publishedNews,
  recentNews,
  duplicateRecent,
  ...bulkRecentNews,
];

const historical = new Map<string, FixtureArticle>([["historical-news", publishedNews]]);
const repository = {
  async resolveArticle(identifier: string) {
    const byId = allArticles.find((item) => item.id === identifier);
    if (byId) return { article: byId, matchedBy: "id" as const };
    const bySlug = allArticles.find((item) => item.slug === identifier);
    if (bySlug) return { article: bySlug, matchedBy: "slug" as const };
    const byHistorical = historical.get(identifier);
    return byHistorical ? { article: byHistorical, matchedBy: "historical" as const } : null;
  },
  async listArticles() {
    return allArticles;
  },
} as SeoRepository;

function pathFor(item: FixtureArticle): string {
  assert.ok(item.slug);
  const prefix = item.contentType === "deep_dive" ? "/deep-dive/" : "/article/";
  return `${prefix}${encodeURIComponent(item.slug)}`;
}

function canonicalFor(item: FixtureArticle): string {
  return `${SITE_ORIGIN}${pathFor(item)}`;
}

const app = express();
app.use(createSeoRouter({ repository, siteOrigin: SITE_ORIGIN, now: () => new Date(NOW) }));
const knownSpaPaths = new Set([pathFor(publishedNews), pathFor(deepDive)]);
app.use((req, res) => {
  if (req.method === "GET" && knownSpaPaths.has(req.path)) {
    res.status(200).type("html").send("<!doctype html><html><body>KNOWN_SPA_FALLBACK</body></html>");
    return;
  }
  res.status(404).type("text/plain").send("Unknown route");
});

let server: Server | undefined;
let localOrigin = "";

before(async () => {
  server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server!.once("error", reject);
    server!.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  localOrigin = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (!server) return;
  await new Promise<void>((resolve, reject) => server!.close((error) => error ? reject(error) : resolve()));
});

async function request(path: string, userAgent: string, headers: Record<string, string> = {}) {
  return fetch(`${localOrigin}${path}`, {
    redirect: "manual",
    headers: { "user-agent": userAgent, ...headers },
  });
}

function attribute(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`, "i"));
  return match?.[1] ?? null;
}

function canonicalHref(html: string): string | null {
  const tags = html.match(/<link\b[^>]*>/gi) ?? [];
  const canonical = tags.find((tag) => attribute(tag, "rel") === "canonical");
  return canonical ? attribute(canonical, "href") : null;
}

function metaContent(html: string, key: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  const tag = tags.find((candidate) => attribute(candidate, "name") === key || attribute(candidate, "property") === key);
  return tag ? attribute(tag, "content") : null;
}

function tagText(html: string, tag: string): string | null {
  const match = html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match?.[1] ?? null;
}

function jsonLd(html: string): Array<Record<string, any>> {
  return [...html.matchAll(/<script\b(?=[^>]*type=["']application\/ld\+json["'])[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((match) => JSON.parse(match[1]) as Record<string, any>);
}

function xmlEntries(xml: string): string[] {
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((match) => match[1]);
}

function xmlTag(fragment: string, tag: string): string | null {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return fragment.match(new RegExp(`<${escaped}>([\\s\\S]*?)<\\/${escaped}>`))?.[1] ?? null;
}

function assertSitemapShape(xml: string): void {
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.equal((xml.match(/<urlset\b/g) ?? []).length, 1);
  assert.equal((xml.match(/<\/urlset>/g) ?? []).length, 1);
  assert.equal((xml.match(/<url>/g) ?? []).length, (xml.match(/<\/url>/g) ?? []).length);
  assert.doesNotMatch(xml, /&(?!amp;|lt;|gt;|quot;|apos;)/);
}

test("canonical news serves the SPA to browsers and complete metadata/content HTML to both bots", async (t) => {
  const browserResponse = await request(pathFor(publishedNews), USER_AGENTS[0].value);
  assert.equal(browserResponse.status, 200);
  assert.match(browserResponse.headers.get("vary") ?? "", /User-Agent/i);
  assert.equal(browserResponse.headers.get("cache-control"), "no-cache, no-store");
  assert.match(await browserResponse.text(), /KNOWN_SPA_FALLBACK/);

  for (const agent of USER_AGENTS.filter((item) => item.bot)) {
    await t.test(agent.name, async () => {
      const response = await request(pathFor(publishedNews), agent.value);
      const html = await response.text();
      assert.equal(response.status, 200);
      assert.match(response.headers.get("vary") ?? "", /User-Agent/i);
      assert.equal(response.headers.get("cache-control"), "no-cache, no-store");
      assert.equal(canonicalHref(html), canonicalFor(publishedNews));
      assert.match(tagText(html, "title") ?? "", /SEO Fixture News Title/);
      assert.equal(tagText(html, "h1"), publishedNews.title);
      assert.equal(metaContent(html, "author"), publishedNews.authorName);
      assert.equal(metaContent(html, "article:published_time"), publishedNews.publishedAt);
      assert.match(html, new RegExp(FINAL_MARKER));
      assert.ok((html.match(/Fixture paragraph \d+/g) ?? []).length >= 100);
      assert.match(html, /https:\/\/source\.example\.com\/original-news/);
      const schemas = jsonLd(html);
      const schema = schemas.find((value) => value["@type"] === "NewsArticle");
      assert.ok(schema);
      assert.equal(schema.headline, publishedNews.title);
      assert.equal(schema.author.name, publishedNews.authorName);
      assert.equal(schema.datePublished, publishedNews.publishedAt);
      assert.equal(schema.url, canonicalFor(publishedNews));
    });
  }
});

test("alternating User-Agents never mix the browser shell and crawler HTML", async () => {
  const sequence = [
    USER_AGENTS[0],
    USER_AGENTS[1],
    USER_AGENTS[0],
    USER_AGENTS[2],
    USER_AGENTS[1],
  ] as const;
  const observedKinds: string[] = [];

  for (const agent of sequence) {
    const response = await request(pathFor(publishedNews), agent.value);
    const body = await response.text();
    assert.equal(response.status, 200, agent.name);
    assert.match(response.headers.get("vary") ?? "", /User-Agent/i, agent.name);
    assert.equal(response.headers.get("cache-control"), "no-cache, no-store", agent.name);

    if (agent.bot) {
      assert.match(body, /<h1>Visible Fixture News Title<\/h1>/, agent.name);
      assert.match(body, new RegExp(FINAL_MARKER), agent.name);
      assert.doesNotMatch(body, /KNOWN_SPA_FALLBACK/, agent.name);
      observedKinds.push("crawler");
    } else {
      assert.match(body, /KNOWN_SPA_FALLBACK/, agent.name);
      assert.doesNotMatch(body, new RegExp(FINAL_MARKER), agent.name);
      observedKinds.push("browser");
    }
  }

  assert.deepEqual(observedKinds, ["browser", "crawler", "browser", "crawler", "crawler"]);
});

test("ID, historical alias, and wrong-route requests permanently redirect with only safe tracking queries", async (t) => {
  const scenarios = [
    { name: "document ID", path: `/article/${publishedNews.id}`, expected: canonicalFor(publishedNews) },
    { name: "historical alias", path: "/article/historical-news", expected: canonicalFor(publishedNews) },
    { name: "wrong route", path: `/deep-dive/${publishedNews.slug}`, expected: canonicalFor(publishedNews) },
    { name: "trailing slash", path: `${pathFor(publishedNews)}/`, expected: canonicalFor(publishedNews) },
  ];
  const query = "?utm_source=newsletter&utm_campaign=p0&token=secret&next=https%3A%2F%2Fevil.example";

  for (const scenario of scenarios) {
    for (const agent of USER_AGENTS) {
      await t.test(`${scenario.name} — ${agent.name}`, async () => {
        const response = await request(`${scenario.path}${query}`, agent.value);
        assert.equal(response.status, 301);
        assert.match(response.headers.get("vary") ?? "", /User-Agent/i);
        const location = response.headers.get("location");
        assert.ok(location);
        const destination = new URL(location);
        assert.equal(`${destination.origin}${destination.pathname}`, scenario.expected);
        assert.deepEqual([...destination.searchParams.keys()].sort(), ["utm_campaign", "utm_source"]);
        assert.equal(destination.searchParams.get("utm_source"), "newsletter");
        assert.equal(destination.searchParams.get("utm_campaign"), "p0");
      });
    }
  }
});

test("missing, draft, and future content return 404 for every User-Agent", async (t) => {
  for (const path of [
    "/article/missing-news",
    `/article/${draft.slug}`,
    `/article/${future.slug}`,
    "/deep-dive/missing-deep-dive",
    `/deep-dive/${draft.slug}`,
    `/deep-dive/${future.slug}`,
  ]) {
    for (const agent of USER_AGENTS) {
      await t.test(`${path} — ${agent.name}`, async () => {
        const response = await request(path, agent.value);
        assert.equal(response.status, 404);
        assert.doesNotMatch(await response.text(), /KNOWN_SPA_FALLBACK/);
      });
    }
  }
});

test("reliably deleted content returns 410 for every User-Agent", async (t) => {
  for (const path of [`/article/${deleted.slug}`, `/deep-dive/${deleted.slug}`]) {
    for (const agent of USER_AGENTS) {
      await t.test(`${path} — ${agent.name}`, async () => {
        assert.equal((await request(path, agent.value)).status, 410);
      });
    }
  }
});

test("Deep Dive canonical HTML is complete for bots and its ID permanently redirects for every User-Agent", async (t) => {
  const browser = await request(pathFor(deepDive), USER_AGENTS[0].value);
  assert.equal(browser.status, 200);
  assert.match(browser.headers.get("vary") ?? "", /User-Agent/i);
  assert.match(await browser.text(), /KNOWN_SPA_FALLBACK/);

  for (const agent of USER_AGENTS.filter((item) => item.bot)) {
    const response = await request(pathFor(deepDive), agent.value);
    const html = await response.text();
    assert.equal(response.status, 200, agent.name);
    assert.equal(canonicalHref(html), canonicalFor(deepDive));
    assert.match(html, /<h2>หัวข้อเชิงลึก<\/h2>/);
    assert.match(html, /<ul>[\s\S]*<li>ประเด็นแรก<\/li>/);
    assert.match(html, /<a href="https:\/\/source\.example\.com\/deep-reference"/);
    assert.match(html, /<img src="https:\/\/images\.example\.com\/deep\.png"/);
    assert.match(html, new RegExp(DEEP_FINAL_MARKER));
    assert.doesNotMatch(html, /\[แหล่งอ้างอิง\]\(/);
    assert.ok(jsonLd(html).some((schema) => schema["@type"] === "Article"));
  }

  for (const agent of USER_AGENTS) {
    await t.test(`ID redirect — ${agent.name}`, async () => {
      const response = await request(`/deep-dive/${deepDive.id}`, agent.value);
      assert.equal(response.status, 301);
      assert.equal(response.headers.get("location"), canonicalFor(deepDive));
    });

    await t.test(`trailing slash redirect — ${agent.name}`, async () => {
      const response = await request(`${pathFor(deepDive)}/`, agent.value);
      assert.equal(response.status, 301);
      assert.equal(response.headers.get("location"), canonicalFor(deepDive));
    });
  }
});

test("Deep Dive collection trailing slash redirects to its canonical URL for every User-Agent", async (t) => {
  for (const agent of USER_AGENTS) {
    await t.test(agent.name, async () => {
      const response = await request("/deep-dive/", agent.value);
      assert.equal(response.status, 301);
      assert.equal(response.headers.get("location"), `${SITE_ORIGIN}/deep-dive`);
    });
  }
});

test("hostile Host headers cannot influence canonical metadata", async () => {
  const response = await request(pathFor(publishedNews), USER_AGENTS[1].value, {
    host: "evil.example",
    "x-forwarded-host": "preview-attacker.web.app",
  });
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.equal(canonicalHref(html), canonicalFor(publishedNews));
  assert.doesNotMatch(html, /evil\.example|preview-attacker/);
});

test("robots policy keeps public content crawlable and references only canonical sitemaps", async () => {
  const response = await request("/robots.txt", USER_AGENTS[0].value, {
    host: "evil.example",
    "x-forwarded-host": "preview-attacker.web.app",
  });
  const body = await response.text();

  assert.equal(response.status, 200);
  assert.match(body, /^Allow: \/$/m);
  assert.match(body, /^Disallow: \/admin$/m);
  assert.match(body, /^Disallow: \/api$/m);
  assert.match(body, /^Disallow: \/api\/articles\/check$/m);
  assert.match(body, /^Disallow: \/api\/articles\/stats$/m);
  assert.match(body, new RegExp(`^Sitemap: ${SITE_ORIGIN}/sitemap\\.xml$`, "m"));
  assert.match(body, new RegExp(`^Sitemap: ${SITE_ORIGIN}/news-sitemap\\.xml$`, "m"));
  assert.doesNotMatch(body, /evil\.example|preview-attacker/);
});

test("unknown public routes return 404 instead of the SPA shell", async () => {
  for (const agent of USER_AGENTS) {
    const response = await request("/unknown-public-route", agent.value);
    assert.equal(response.status, 404, agent.name);
  }
});

test("main sitemap contains only deduplicated canonical published slug URLs with real lastmod", async () => {
  const response = await request("/sitemap.xml", USER_AGENTS[0].value);
  const xml = await response.text();
  assert.equal(response.status, 200);
  assertSitemapShape(xml);
  const entries = xmlEntries(xml);
  const locs = entries.map((entry) => xmlTag(entry, "loc")).filter((value): value is string => Boolean(value));
  assert.equal(locs.length, new Set(locs).size);
  assert.ok(locs.every((loc) => new URL(loc).origin === SITE_ORIGIN));

  const expected = new Set(allArticles
    .filter((item) => item.status === "published" && item.slug && Date.parse(item.publishedAt) <= NOW.getTime())
    .map(canonicalFor));
  const contentLocs = new Set(locs.filter((loc) => /\/(?:article|deep-dive)\/.+/.test(new URL(loc).pathname)));
  assert.deepEqual([...contentLocs].sort(), [...expected].sort());
  for (const excluded of [draft, deleted, future, noSlug]) assert.ok(!locs.some((loc) => loc.includes(excluded.id) || (excluded.slug && loc.endsWith(`/${excluded.slug}`))));
  assert.equal(locs.filter((loc) => loc === canonicalFor(recentNews)).length, 1);
  assert.ok(!locs.some((loc) => loc.endsWith(`/${publishedNews.id}`) || loc.endsWith(`/${deepDive.id}`)));
  const newsEntry = entries.find((entry) => xmlTag(entry, "loc") === canonicalFor(publishedNews));
  assert.ok(newsEntry);
  assert.equal(xmlTag(newsEntry, "lastmod"), publishedNews.updatedAt);
});

test("news sitemap contains at most 1000 unique recent canonical news URLs with valid escaped XML", async () => {
  const response = await request("/news-sitemap.xml", USER_AGENTS[0].value);
  const xml = await response.text();
  assert.equal(response.status, 200);
  assertSitemapShape(xml);
  assert.match(xml, /xmlns:news="http:\/\/www\.google\.com\/schemas\/sitemap-news\/0\.9"/);
  const entries = xmlEntries(xml);
  assert.equal(entries.length, 1_000);
  assert.equal((xml.match(/<news:news>/g) ?? []).length, entries.length);

  const eligible = new Set(allArticles
    .filter((item) => item.status === "published" && item.contentType === "news" && item.slug)
    .filter((item) => Date.parse(item.publishedAt) <= NOW.getTime() && Date.parse(item.publishedAt) >= NOW.getTime() - 48 * 60 * 60 * 1_000)
    .map(canonicalFor));
  const locs = entries.map((entry) => xmlTag(entry, "loc"));
  assert.equal(locs.length, new Set(locs).size);
  assert.ok(locs.every((loc) => Boolean(loc && eligible.has(loc) && new URL(loc).pathname.startsWith("/article/"))));
  assert.ok(!locs.includes(canonicalFor(deepDive)));
  assert.ok(!locs.includes(canonicalFor(oldNews)));
  assert.ok(!locs.includes(canonicalFor(future)));
  assert.match(xml, /<news:title>Recent &amp; &lt;News&gt;<\/news:title>/);

  const dates = entries.map((entry) => xmlTag(entry, "news:publication_date"));
  for (const date of dates) {
    assert.ok(date && Number.isFinite(Date.parse(date)));
    assert.ok(Date.parse(date) <= NOW.getTime());
    assert.ok(Date.parse(date) >= NOW.getTime() - 48 * 60 * 60 * 1_000);
  }
  const timestamps = dates.map((date) => Date.parse(date!));
  assert.deepEqual(timestamps, [...timestamps].sort((a, b) => b - a));
});
