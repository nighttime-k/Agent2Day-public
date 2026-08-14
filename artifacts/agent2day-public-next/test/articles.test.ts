import assert from "node:assert/strict";
import test from "node:test";
import type { PublicArticleDto } from "@workspace/api-zod";
import {
  getPublicDeepDiveBySlug,
  getPublicNewsArticleBySlug,
} from "../src/lib/server/articles";
import { PublicDataError } from "../src/lib/server/errors";

const article: PublicArticleDto = {
  id: "article-id",
  slug: "canonical-slug",
  title: "Title",
  seoTitle: null,
  summary: "Summary",
  metaDescription: null,
  content: "Body",
  contentType: "news",
  contentFormat: "plain",
  authorName: "Agent2Day Editorial Team",
  imageUrl: null,
  audioUrl: null,
  sourceUrl: null,
  sourceTitle: null,
  publishedAt: "2026-07-17T00:00:00.000Z",
  updatedAt: null,
  estimatedReadMinutes: 2,
  category: null,
  tags: [],
};
const apiRecord = { ...article, status: "published" };

test("data layer resolves canonical slug, Firestore ID, and historical alias identity", async () => {
  for (const identifier of [
    "canonical-slug",
    "article-id",
    "historical-alias",
  ]) {
    const result = await getPublicNewsArticleBySlug(identifier, {
      baseUrl: new URL("https://api.example.test"),
      fetchImpl: async () => Response.json(apiRecord),
    });
    assert.equal(result.canonicalPath, "/article/canonical-slug");
    assert.equal(result.isCanonicalIdentifier, identifier === "canonical-slug");
  }
});

test("data layer decodes a percent-encoded Unicode route segment exactly once", async () => {
  const unicodeSlug = "ข่าว-ai-วันนี้";
  const unicodeRecord = { ...apiRecord, slug: unicodeSlug };
  const encodedSlug = encodeURIComponent(unicodeSlug);

  const result = await getPublicNewsArticleBySlug(encodedSlug, {
    baseUrl: new URL("https://api.example.test"),
    fetchImpl: async (input) => {
      assert.equal(
        new URL(String(input)).pathname,
        `/api/articles/${encodedSlug}`,
      );
      return Response.json(unicodeRecord);
    },
  });

  assert.equal(result.article.slug, unicodeSlug);
  assert.equal(result.canonicalPath, `/article/${encodedSlug}`);
  assert.equal(result.isCanonicalIdentifier, true);
});

test("data layer enforces content type and provides the reliable canonical target", async () => {
  await assert.rejects(
    getPublicDeepDiveBySlug("canonical-slug", {
      baseUrl: new URL("https://api.example.test"),
      fetchImpl: async () => Response.json(apiRecord),
    }),
    (error: unknown) =>
      error instanceof PublicDataError &&
      error.category === "wrong_content_type" &&
      error.canonicalPath === "/article/canonical-slug",
  );
});

test("data layer treats malformed and genuinely missing identifiers as not_found", async () => {
  await assert.rejects(
    getPublicNewsArticleBySlug("bad/slug"),
    (error: unknown) =>
      error instanceof PublicDataError && error.category === "not_found",
  );
  await assert.rejects(
    getPublicNewsArticleBySlug("bad%2Fslug"),
    (error: unknown) =>
      error instanceof PublicDataError && error.category === "not_found",
  );
  await assert.rejects(
    getPublicNewsArticleBySlug("bad%ZZslug"),
    (error: unknown) =>
      error instanceof PublicDataError && error.category === "not_found",
  );
  await assert.rejects(
    getPublicNewsArticleBySlug("missing", {
      baseUrl: new URL("https://api.example.test"),
      fetchImpl: async () => new Response("", { status: 404 }),
    }),
    (error: unknown) =>
      error instanceof PublicDataError && error.category === "not_found",
  );
});
