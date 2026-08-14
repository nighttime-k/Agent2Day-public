import assert from "node:assert/strict";
import test from "node:test";

import { PublicArticleApiResponseSchema } from "@workspace/api-zod";

import { PUBLIC_API_USER_AGENT, requestPublicApi } from "../src/lib/server/api-client";
import { PublicDataError } from "../src/lib/server/errors";

const articlePayload = {
  id: "article-1",
  slug: "safe-slug",
  title: "Public title",
  summary: "Public summary",
  content: "Public body",
  contentType: "news",
  status: "published",
  categoryId: "cat-1",
  categoryName: "AI",
  categorySlug: "ai",
  tags: [{ name: "AI", slug: "ai" }],
  longFormDraft: { content: "private draft" },
  processingStatus: "internal",
  viewCount: 999,
};

test("validates and strips private upstream article fields", async () => {
  let userAgent = "";
  const result = await requestPublicApi({
    path: "/api/articles/safe-slug",
    operation: "testArticle",
    schema: PublicArticleApiResponseSchema,
    baseUrl: new URL("https://api.example.test"),
    fetchImpl: async (_input, init) => {
      userAgent = new Headers(init?.headers).get("user-agent") ?? "";
      return Response.json(articlePayload);
    },
  });

  assert.equal(userAgent, PUBLIC_API_USER_AGENT);
  assert.equal(result.title, "Public title");
  assert.equal(result.category?.slug, "ai");
  assert.equal("longFormDraft" in result, false);
  assert.equal("processingStatus" in result, false);
  assert.equal("viewCount" in result, false);
});

test("distinguishes actual not found, invalid response, unavailable, and timeout", async (t) => {
  const cases: Array<{ name: string; expected: string; fetchImpl: typeof fetch; timeoutMs?: number; notFoundOn404?: boolean }> = [
    { name: "actual missing content", expected: "not_found", notFoundOn404: true, fetchImpl: async () => new Response("", { status: 404 }) },
    { name: "service route missing", expected: "unavailable", fetchImpl: async () => new Response("", { status: 404 }) },
    { name: "invalid response", expected: "invalid_response", fetchImpl: async () => Response.json({ title: "missing fields" }) },
    { name: "unavailable", expected: "unavailable", fetchImpl: async () => { throw new Error("network"); } },
    {
      name: "timeout",
      expected: "timeout",
      timeoutMs: 100,
      fetchImpl: async (_input, init) => new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      }),
    },
  ];

  for (const item of cases) {
    await t.test(item.name, async () => {
      await assert.rejects(
        requestPublicApi({
          path: "/api/articles/example",
          operation: "testFailure",
          schema: PublicArticleApiResponseSchema,
          baseUrl: new URL("https://api.example.test"),
          fetchImpl: item.fetchImpl,
          timeoutMs: item.timeoutMs,
          notFoundOn404: item.notFoundOn404,
        }),
        (error: unknown) => error instanceof PublicDataError && error.category === item.expected,
      );
    });
  }
});
