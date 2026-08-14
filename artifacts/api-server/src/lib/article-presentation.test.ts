import assert from "node:assert/strict";
import test from "node:test";
import {
  CANONICAL_PRODUCTION_ORIGIN,
  EDITORIAL_AUTHOR_NAME,
  SITE_NAME,
  getCanonicalArticlePath,
  isPermanentlyRemoved,
  isPubliclyPublished,
  parseArticleBlocks,
  renderArticleBlocksToHtml,
  resolveCanonicalSiteOrigin,
  selectArticlePresentation,
} from "@workspace/article-presentation";

test("plain article content keeps all 101 paragraphs without truncation", () => {
  const finalMarker = "FINAL_PARAGRAPH_MARKER_101";
  const content = Array.from({ length: 101 }, (_, index) =>
    index === 100 ? finalMarker : `Paragraph ${index + 1}`,
  ).join("\n\n");

  const blocks = parseArticleBlocks(content, "plain");
  const html = renderArticleBlocksToHtml(blocks, CANONICAL_PRODUCTION_ORIGIN, "plain");

  assert.equal(blocks.length, 101);
  assert.deepEqual(blocks.at(-1), { type: "paragraph", text: finalMarker });
  assert.equal(html.match(/<p>/g)?.length, 101);
  assert.match(html, new RegExp(`<p>${finalMarker}</p>`));
});

test("plain article content preserves Markdown-like text literally in crawler HTML", () => {
  const content = [
    "**value** [label](https://example.com) ![text](https://example.com/image.png)",
    "`inline code` <script>alert('unsafe')</script>",
  ].join("\n");
  const html = renderArticleBlocksToHtml(
    parseArticleBlocks(content, "plain"),
    CANONICAL_PRODUCTION_ORIGIN,
    "plain",
  );

  assert.match(
    html,
    /\*\*value\*\* \[label\]\(https:\/\/example\.com\) !\[text\]\(https:\/\/example\.com\/image\.png\)/,
  );
  assert.match(html, /`inline code` &lt;script&gt;alert\(&#39;unsafe&#39;\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<(?:strong|a|img|code|script)\b/i);
});

test("Markdown renders headings, lists, images, and inline links as escaped usable HTML", () => {
  const markdown = [
    '## หัวข้อ <script>alert("unsafe")</script>',
    "",
    "- รายการ **สำคัญ**",
    "- อ่าน [แหล่งข่าว](https://example.com/source?one=1&two=2)",
    "",
    "![ภาพ <ปก>](https://images.example.com/cover.png?one=1&two=2)",
    "",
    "ย่อหน้าที่มี [text](https://example.com/story) และ `code <tag>`",
  ].join("\n");

  const html = renderArticleBlocksToHtml(
    parseArticleBlocks(markdown, "markdown"),
    CANONICAL_PRODUCTION_ORIGIN,
  );

  assert.match(html, /<h2>หัวข้อ &lt;script&gt;alert\(&quot;unsafe&quot;\)&lt;\/script&gt;<\/h2>/);
  assert.match(html, /<ul>/);
  assert.match(html, /<li>รายการ <strong>สำคัญ<\/strong><\/li>/);
  assert.match(
    html,
    /<a href="https:\/\/example\.com\/source\?one=1&amp;two=2" target="_blank" rel="noopener noreferrer">แหล่งข่าว<\/a>/,
  );
  assert.match(
    html,
    /<img src="https:\/\/images\.example\.com\/cover\.png\?one=1&amp;two=2" alt="ภาพ &lt;ปก&gt;"/,
  );
  assert.match(html, /<a href="https:\/\/example\.com\/story"[^>]*>text<\/a>/);
  assert.match(html, /<code>code &lt;tag&gt;<\/code>/);
  assert.doesNotMatch(html, /<script>/i);
  assert.doesNotMatch(html, /\[text\]\(https:\/\/example\.com\/story\)/);
  assert.doesNotMatch(html, /\[แหล่งข่าว\]\(https:\/\/example\.com\/source/);
});

test("javascript and data content URLs never become clickable links or images", () => {
  const markdown = [
    "[bad-js](javascript:alert) [bad-data](data:text/html;base64,PGgxPkJhZDwvaDE+)",
    "",
    "![bad-js-image](javascript:alert)",
    "",
    "![bad-data-image](data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=)",
  ].join("\n");

  const html = renderArticleBlocksToHtml(
    parseArticleBlocks(markdown, "markdown"),
    CANONICAL_PRODUCTION_ORIGIN,
  );

  assert.match(html, /bad-js/);
  assert.match(html, /bad-data/);
  assert.doesNotMatch(html, /<a\b/i);
  assert.doesNotMatch(html, /<img\b/i);
  assert.doesNotMatch(html, /(?:href|src)="(?:javascript|data):/i);
});

test("Markdown links and images preserve balanced parentheses in URLs", () => {
  const markdown = [
    "[documentation](https://example.com/a_(b))",
    "",
    "![diagram](https://images.example.com/flow_(v2).png)",
    "",
    "Before ![inline diagram](https://images.example.com/inline_(v3).png) after",
  ].join("\n");
  const html = renderArticleBlocksToHtml(
    parseArticleBlocks(markdown, "markdown"),
    CANONICAL_PRODUCTION_ORIGIN,
  );

  assert.match(html, /href="https:\/\/example\.com\/a_\(b\)"/);
  assert.match(html, /src="https:\/\/images\.example\.com\/flow_\(v2\)\.png"/);
  assert.match(
    html,
    /<p>Before <img src="https:\/\/images\.example\.com\/inline_\(v3\)\.png" alt="inline diagram"[^>]*\/> after<\/p>/,
  );
  assert.doesNotMatch(html, /\)<\/a>\)/);
  assert.doesNotMatch(html, /!\[inline diagram\]/);
});

test("article presentation follows deterministic title, description, author, and date fallbacks", () => {
  const explicit = selectArticlePresentation({
    slug: "policy",
    title: "Visible title",
    seoTitle: "SEO title",
    summary: "Visible summary",
    metaDescription: "Metadata description",
    authorName: "Reporter Name",
    publishedAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-02T00:00:00.000Z",
  });

  assert.equal(explicit.visibleTitle, "Visible title");
  assert.equal(explicit.metadataTitle, "SEO title");
  assert.equal(explicit.metadataDescription, "Metadata description");
  assert.equal(explicit.authorName, "Reporter Name");
  assert.equal(explicit.publishedAt, "2026-07-01T00:00:00.000Z");
  assert.equal(explicit.modifiedAt, "2026-07-02T00:00:00.000Z");

  const fallback = selectArticlePresentation({
    slug: "fallback",
    title: "  Actual title  ",
    seoTitle: "   ",
    summary: "  Summary fallback  ",
    metaDescription: "   ",
    authorName: "   ",
    publishedAt: "2026-07-03T00:00:00.000Z",
    updatedAt: "not-a-date",
  });

  assert.equal(fallback.visibleTitle, "Actual title");
  assert.equal(fallback.metadataTitle, "Actual title");
  assert.equal(fallback.metadataDescription, "Summary fallback");
  assert.equal(fallback.authorName, EDITORIAL_AUTHOR_NAME);
  assert.equal(fallback.publishedAt, "2026-07-03T00:00:00.000Z");
  assert.equal(fallback.modifiedAt, fallback.publishedAt);

  const defaulted = selectArticlePresentation({ contentType: "deep_dive" });
  assert.equal(defaulted.visibleTitle, SITE_NAME);
  assert.equal(defaulted.metadataTitle, SITE_NAME);
  assert.equal(defaulted.metadataDescription, "บทความเชิงลึกด้าน AI และเทคโนโลยีจาก Agent2Day");
  assert.equal(defaulted.authorName, EDITORIAL_AUTHOR_NAME);
  assert.equal(defaulted.publishedAt, null);
  assert.equal(defaulted.modifiedAt, null);
});

test("production canonical origin ignores hostile APP_URL and request-like preview hosts", () => {
  const origin = resolveCanonicalSiteOrigin({
    nodeEnv: "production",
    appUrl: "https://hostile.example",
    developmentOrigin: "https://request-preview-123.web.app",
  });

  assert.equal(origin, CANONICAL_PRODUCTION_ORIGIN);
  assert.doesNotMatch(origin, /hostile|preview/);
});

test("canonical origin uses the API port in development and preserves safe overrides", () => {
  assert.equal(
    resolveCanonicalSiteOrigin({ nodeEnv: "development" }),
    "http://localhost:3000",
  );
  assert.equal(
    resolveCanonicalSiteOrigin({
      nodeEnv: "development",
      appUrl: "http://localhost:5173/",
    }),
    "http://localhost:5173",
  );
  assert.equal(
    resolveCanonicalSiteOrigin({
      nodeEnv: "development",
      appUrl: "javascript:alert(1)",
    }),
    "http://localhost:3000",
  );
  assert.equal(
    resolveCanonicalSiteOrigin({
      nodeEnv: "production",
      appUrl: "http://localhost:5173",
    }),
    CANONICAL_PRODUCTION_ORIGIN,
  );
});

test("canonical article paths safely encode Thai slugs for news and Deep Dive", () => {
  const thaiSlug = "เอไอ-วันนี้";
  const encodedSlug = encodeURIComponent(thaiSlug);

  assert.equal(getCanonicalArticlePath({ slug: thaiSlug, contentType: "news" }), `/article/${encodedSlug}`);
  assert.equal(
    getCanonicalArticlePath({ slug: thaiSlug, contentType: "deep_dive" }),
    `/deep-dive/${encodedSlug}`,
  );
});

test("published, draft, deleted, and future publication states are distinguished", () => {
  const now = new Date("2026-07-15T00:00:00.000Z");
  const published = { status: "published", publishedAt: "2026-07-14T00:00:00.000Z" };
  const draft = { status: "draft", publishedAt: "2026-07-14T00:00:00.000Z" };
  const deleted = { status: "deleted", publishedAt: "2026-07-14T00:00:00.000Z" };
  const future = { status: "published", publishedAt: "2026-07-16T00:00:00.000Z" };
  const legacyWithoutDate = { status: "published" };
  const legacyWithInvalidDate = { status: "published", publishedAt: "not-a-date" };

  assert.equal(isPubliclyPublished(published, now), true);
  assert.equal(isPermanentlyRemoved(published), false);
  assert.equal(isPubliclyPublished(draft, now), false);
  assert.equal(isPermanentlyRemoved(draft), false);
  assert.equal(isPubliclyPublished(deleted, now), false);
  assert.equal(isPermanentlyRemoved(deleted), true);
  assert.equal(isPubliclyPublished(future, now), false);
  assert.equal(isPermanentlyRemoved(future), false);
  assert.equal(isPubliclyPublished(legacyWithoutDate, now), true);
  assert.equal(isPubliclyPublished(legacyWithInvalidDate, now), true);
});

test("malformed Firestore date values and Unicode slugs fail safely", () => {
  assert.equal(selectArticlePresentation({ publishedAt: { toDate: () => "not-a-date" } }).publishedAt, null);
  assert.equal(selectArticlePresentation({ publishedAt: { toDate: () => { throw new Error("bad timestamp"); } } }).publishedAt, null);
  assert.equal(getCanonicalArticlePath({ slug: "bad-\ud800-slug", contentType: "news" }), null);
});
