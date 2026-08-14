import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  createArticleDetailHandler,
  slugifyTag,
  type ArticleDetailDocument,
  type ArticleDetailRecord,
} from "./article-detail-handler";
import {
  createArticleDetailReadAdapter,
  type ArticleDetailQuerySnapshot,
  type ArticleDetailReadCapability,
} from "./article-detail-read-adapter";

type ArticleData = Record<string, any>;
type FixtureDocumentReference = {
  kind: "document";
  collectionName: string;
  id: string;
};
type FixtureCollection = { kind: "collection"; collectionName: string };
type FixtureQuery = {
  kind: "query";
  collectionName: string;
  filters: Array<{ fieldPath: string; operation: string; value: unknown }>;
  limit?: number;
};
type FixtureConstraint =
  | { kind: "where"; fieldPath: string; operation: string; value: unknown }
  | { kind: "limit"; value: number };

const thaiText =
  "\u0E02\u0E48\u0E32\u0E27 \u0E1B\u0E31\u0E0D\u0E0D\u0E32\u0E1B\u0E23\u0E30\u0E14\u0E34\u0E29\u0E10\u0E4C";
const thaiTag =
  "\u0E1B\u0E31\u0E0D\u0E0D\u0E32\u0E1B\u0E23\u0E30\u0E14\u0E34\u0E29\u0E10\u0E4C";

function snapshot(id: string, data: ArticleData | undefined) {
  return {
    id,
    exists: () => data !== undefined,
    data: () => data,
  };
}

function document(id: string, data: ArticleData): ArticleDetailDocument {
  return { id, data: () => data };
}

function readFixtureDocuments(
  source: FixtureCollection | FixtureQuery,
  stores: Map<string, Map<string, ArticleData>>,
): ArticleDetailDocument[] {
  const store = stores.get(source.collectionName) ?? new Map();
  let entries = [...store.entries()];

  if (source.kind === "query") {
    entries = entries.filter(([, data]) =>
      source.filters.every(({ fieldPath, operation, value }) => {
        const field = data[fieldPath];
        if (operation === "==") return field === value;
        if (operation === "array-contains") {
          return Array.isArray(field) && field.includes(value);
        }
        return false;
      }),
    );
    if (source.limit !== undefined) entries = entries.slice(0, source.limit);
  }

  return entries.map(([id, data]) => document(id, data));
}

function createStrictCapability(
  stores: Map<string, Map<string, ArticleData>>,
  options: { hiddenWrite?: boolean } = {},
) {
  const fixtureDb = { kind: "fixture-db" };
  const allowed = new Set([
    "db",
    "collection",
    "doc",
    "getDoc",
    "getDocs",
    "limit",
    "query",
    "where",
  ]);
  const accessed = new Set<string>();
  let forbiddenAccesses = 0;
  let strictDb: ArticleDetailReadCapability;

  const capability: ArticleDetailReadCapability = {
    db: fixtureDb,
    collection(database, collectionPath) {
      assert.equal(database, fixtureDb);
      return {
        kind: "collection",
        collectionName: collectionPath,
      } satisfies FixtureCollection;
    },
    doc(database, collectionPath, documentId) {
      assert.equal(database, fixtureDb);
      return {
        kind: "document",
        collectionName: collectionPath,
        id: documentId,
      } satisfies FixtureDocumentReference;
    },
    async getDoc(reference) {
      const documentReference = reference as FixtureDocumentReference;
      if (options.hiddenWrite && documentReference.id === "hidden-write-id") {
        (strictDb as unknown as Record<string, unknown>).updateDoc;
      }
      const store = stores.get(documentReference.collectionName) ?? new Map();
      return snapshot(documentReference.id, store.get(documentReference.id));
    },
    async getDocs(source): Promise<ArticleDetailQuerySnapshot> {
      const documents = readFixtureDocuments(
        source as FixtureCollection | FixtureQuery,
        stores,
      );
      return { empty: documents.length === 0, docs: documents };
    },
    limit(value) {
      return { kind: "limit", value } satisfies FixtureConstraint;
    },
    query(source, ...constraints) {
      const base = source as FixtureCollection | FixtureQuery;
      const filters = base.kind === "query" ? [...base.filters] : [];
      let limitValue = base.kind === "query" ? base.limit : undefined;
      for (const constraint of constraints as FixtureConstraint[]) {
        if (constraint.kind === "where") filters.push(constraint);
        if (constraint.kind === "limit") limitValue = constraint.value;
      }
      return {
        kind: "query",
        collectionName: base.collectionName,
        filters,
        limit: limitValue,
      } satisfies FixtureQuery;
    },
    where(fieldPath, operation, value) {
      return {
        kind: "where",
        fieldPath,
        operation,
        value,
      } satisfies FixtureConstraint;
    },
  };

  strictDb = new Proxy(capability, {
    get(target, property, receiver) {
      if (typeof property !== "string" || !allowed.has(property)) {
        forbiddenAccesses++;
        throw new Error(
          `forbidden article-detail capability: ${String(property)}`,
        );
      }
      accessed.add(property);
      return Reflect.get(target, property, receiver);
    },
  });

  return {
    strictDb,
    accessed,
    get forbiddenAccesses() {
      return forbiddenAccesses;
    },
  };
}

function createHarness(
  options: {
    isAdmin?: boolean;
    affiliateFailure?: boolean;
    hiddenWrite?: boolean;
  } = {},
) {
  const articles = new Map<string, ArticleData>([
    [
      "published-id",
      {
        status: "published",
        publishedAt: "2026-07-01T00:00:00.000Z",
        slug: "current-slug",
        previousSlugs: ["historical-slug"],
        title: "Published article",
        categoryId: "cat-ai",
        viewCount: 7,
        longFormDraft: "private draft",
        tags: ["AI"],
        tagSlugs: ["ai"],
      },
    ],
    [
      "unpublished-id",
      {
        status: "draft",
        publishedAt: "2026-07-01T00:00:00.000Z",
        slug: "draft-slug",
        viewCount: 3,
        longFormDraft: "private draft",
      },
    ],
    [
      "future-id",
      {
        status: "published",
        publishedAt: "2099-07-01T00:00:00.000Z",
        slug: "future-slug",
        viewCount: 2,
      },
    ],
    [
      "deleted-id",
      {
        status: "deleted",
        publishedAt: "2026-07-01T00:00:00.000Z",
        slug: "deleted-slug",
        viewCount: 4,
      },
    ],
    [
      "hidden-write-id",
      {
        status: "published",
        publishedAt: "2026-07-01T00:00:00.000Z",
        viewCount: 9,
      },
    ],
  ]);
  const categories = new Map<string, ArticleData>([
    ["cat-ai", { name: "AI News", slug: "ai-news" }],
  ]);
  const affiliates = new Map<string, ArticleData>([
    [
      "active-ai",
      {
        name: "AI Partner",
        isActive: true,
        keywords: ["ai"],
        logoUrl: "https://example.com/logo.png",
      },
    ],
    ["inactive-ai", { name: "Inactive", isActive: false, keywords: ["ai"] }],
    ["other-topic", { name: "Other", isActive: true, keywords: ["finance"] }],
  ]);
  const stores = new Map([
    ["articles", articles],
    ["categories", categories],
    ["affiliate_items", affiliates],
  ]);
  const capability = createStrictCapability(stores, {
    hiddenWrite: options.hiddenWrite,
  });
  const reads = createArticleDetailReadAdapter(capability.strictDb);
  const handler = createArticleDetailHandler({
    reads,
    isAdminRequest: async () => options.isAdmin === true,
  });

  return { articles, categories, affiliates, capability, reads, handler };
}

function responseRecorder() {
  let statusCode = 200;
  let body: any;
  return {
    response: {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(value: any) {
        body = value;
        return this;
      },
    },
    read() {
      return { statusCode, body };
    },
  };
}

async function requestArticle(
  harness: ReturnType<typeof createHarness>,
  identifier: unknown,
) {
  const recorder = responseRecorder();
  await harness.handler(
    { params: { id: identifier } } as any,
    recorder.response as any,
  );
  return recorder.read();
}

function source(name: string) {
  return readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8");
}

test("strict capability allowlist rejects unknown writes and leaves fixture unchanged", () => {
  const harness = createHarness();
  const before = structuredClone(harness.articles.get("published-id"));
  assert.equal("updateDoc" in (harness.capability.strictDb as object), false);
  assert.throws(
    () =>
      (harness.capability.strictDb as unknown as Record<string, unknown>)
        .updateDoc,
    /forbidden article-detail capability/,
  );
  assert.equal(harness.capability.forbiddenAccesses, 1);
  assert.deepEqual(harness.articles.get("published-id"), before);
});

test("normal request uses the actual adapter and the same strict proxy", async () => {
  const harness = createHarness();
  const result = await requestArticle(harness, "current-slug");
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.viewCount, 7);
  assert.ok(harness.capability.accessed.has("getDoc"));
  assert.ok(harness.capability.accessed.has("getDocs"));
  assert.ok(harness.capability.accessed.has("collection"));
  assert.ok(harness.capability.accessed.has("doc"));
  assert.ok(harness.capability.accessed.has("query"));
  assert.equal(harness.capability.forbiddenAccesses, 0);
});

test("forbidden access hidden inside a read primitive is detected", async () => {
  const harness = createHarness({ hiddenWrite: true });
  const before = structuredClone(harness.articles.get("hidden-write-id"));
  const result = await requestArticle(harness, "hidden-write-id");
  assert.equal(result.statusCode, 500);
  assert.match(result.body.error, /Failed to fetch article details/);
  assert.equal(harness.capability.forbiddenAccesses, 1);
  assert.deepEqual(harness.articles.get("hidden-write-id"), before);
});

test("handler and read adapter contain no direct database mutation path", () => {
  const forbidden =
    /@workspace\/db|updateDoc|setDoc|deleteDoc|addDoc|increment|writeBatch|runTransaction|bulkWriter/;
  assert.doesNotMatch(source("./article-detail-handler.ts"), forbidden);
  assert.doesNotMatch(source("./article-detail-read-adapter.ts"), forbidden);
});

test("production adapter imports exactly the approved read operations", () => {
  const routeSource = source("./article-detail-route.ts");
  const match = routeSource.match(
    /import\s*\{([\s\S]*?)\}\s*from\s*"@workspace\/db";/,
  );
  assert.ok(
    match,
    "production adapter must have one explicit @workspace/db import",
  );
  const imported = match[1]
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
    .sort();
  assert.deepEqual(
    imported,
    [
      "collection",
      "db",
      "doc",
      "getDoc",
      "getDocs",
      "limit",
      "query",
      "where",
    ].sort(),
  );
  assert.doesNotMatch(
    routeSource,
    /updateDoc|setDoc|deleteDoc|addDoc|increment|writeBatch|runTransaction|bulkWriter/,
  );
});

test("detail route registration is isolated and singular", () => {
  const articlesSource = source("./articles.ts");
  assert.equal(
    (articlesSource.match(/router\.get\("\/articles\/:id"/g) ?? []).length,
    1,
  );
  assert.match(
    articlesSource,
    /router\.get\("\/articles\/:id", createProductionArticleDetailHandler\(\)\);/,
  );
  assert.doesNotMatch(
    articlesSource,
    /articleDetailReads|forbiddenArticleDetailMutations|createArticleDetailHandler/,
  );
  assert.doesNotMatch(articlesSource, /affiliate_items|previousSlugs/);
});

test("public document-ID GET preserves count and strips longFormDraft", async () => {
  const harness = createHarness();
  const before = structuredClone(harness.articles.get("published-id"));
  const result = await requestArticle(harness, "published-id");
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.id, "published-id");
  assert.equal(result.body.viewCount, 7);
  assert.equal(result.body.longFormDraft, undefined);
  assert.deepEqual(harness.articles.get("published-id"), before);
});

test("current slug resolves to the correct document without a write", async () => {
  const harness = createHarness();
  const result = await requestArticle(harness, "current-slug");
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.id, "published-id");
  assert.equal(harness.capability.forbiddenAccesses, 0);
});

test("historical slug resolves through previousSlugs without a write", async () => {
  const harness = createHarness();
  const result = await requestArticle(harness, "historical-slug");
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.id, "published-id");
  assert.equal(harness.capability.forbiddenAccesses, 0);
});

test("repeated anonymous GET uses one handler, adapter, proxy, and persisted record", async () => {
  const harness = createHarness();
  const before = structuredClone(harness.articles.get("published-id"));
  const first = await requestArticle(harness, "published-id");
  const second = await requestArticle(harness, "published-id");
  assert.equal(first.body.viewCount, 7);
  assert.equal(second.body.viewCount, 7);
  assert.deepEqual(harness.articles.get("published-id"), before);
  assert.equal(harness.capability.forbiddenAccesses, 0);
  assert.ok(harness.reads);
});

test("unpublished and missing articles return 404 without writes", async () => {
  const harness = createHarness();
  assert.equal(
    (await requestArticle(harness, "unpublished-id")).statusCode,
    404,
  );
  assert.equal((await requestArticle(harness, "missing-id")).statusCode, 404);
  assert.equal(harness.capability.forbiddenAccesses, 0);
});

test("admin visibility and future/deleted public behavior remain unchanged", async () => {
  const admin = createHarness({ isAdmin: true });
  const adminResult = await requestArticle(admin, "unpublished-id");
  assert.equal(adminResult.statusCode, 200);
  assert.equal(adminResult.body.longFormDraft, "private draft");
  assert.equal(adminResult.body.viewCount, 3);

  const publicHarness = createHarness();
  assert.equal(
    (await requestArticle(publicHarness, "future-id")).statusCode,
    404,
  );
  assert.equal(
    (await requestArticle(publicHarness, "deleted-id")).statusCode,
    404,
  );
  assert.equal(publicHarness.capability.forbiddenAccesses, 0);
});

test("invalid params return 400 without lookup or mutation", async () => {
  const harness = createHarness();
  const recorder = responseRecorder();
  await harness.handler(
    { params: { id: 42 } } as any,
    recorder.response as any,
  );
  assert.equal(recorder.read().statusCode, 400);
  assert.equal(harness.capability.accessed.size, 0);
  assert.equal(harness.capability.forbiddenAccesses, 0);
});

test("category metadata and Thai fallback remain stable", async () => {
  const harness = createHarness();
  const result = await requestArticle(harness, "published-id");
  assert.equal(result.body.categoryName, "AI News");
  assert.equal(result.body.categorySlug, "ai-news");

  harness.categories.set("cat-ai", { name: thaiText });
  const fallback = await requestArticle(harness, "published-id");
  assert.equal(fallback.body.categoryName, thaiText);
  assert.equal(fallback.body.categorySlug, thaiText.replace(" ", "-"));
});

test("affiliate matching and read-failure fallback remain read-only", async () => {
  const harness = createHarness();
  const result = await requestArticle(harness, "published-id");
  assert.deepEqual(result.body.affiliateLinks, [
    {
      id: "active-ai",
      name: "AI Partner",
      url: "/api/affiliates/active-ai/redirect",
      logoUrl: "https://example.com/logo.png",
      description: null,
    },
  ]);

  const failure = createHarness();
  failure.reads.getAffiliateItems = async () => {
    throw new Error("affiliate read failed");
  };
  const failureResult = await requestArticle(failure, "published-id");
  assert.equal(failureResult.statusCode, 200);
  assert.deepEqual(failureResult.body.affiliateLinks, []);
  assert.equal(failure.capability.forbiddenAccesses, 0);
});

test("Thai tag and affiliate matching remains read-only", async () => {
  const harness = createHarness();
  harness.articles.get("published-id")!.tags = [thaiTag];
  harness.affiliates.clear();
  harness.affiliates.set("active-thai", {
    name: "Thai Partner",
    isActive: true,
    keywords: [thaiTag],
  });
  const result = await requestArticle(harness, "published-id");
  assert.equal(result.body.affiliateLinks[0].id, "active-thai");
  assert.equal(harness.capability.forbiddenAccesses, 0);
});

test("explicit tagSlugs participate in affiliate matching", async () => {
  const harness = createHarness();
  const article = harness.articles.get("published-id")!;
  article.tags = [];
  article.tagSlugs = [thaiTag];
  harness.affiliates.clear();
  harness.affiliates.set("active-explicit", {
    name: "Explicit Thai Partner",
    isActive: true,
    keywords: [thaiTag],
  });
  const result = await requestArticle(harness, "published-id");
  assert.equal(result.body.affiliateLinks[0].id, "active-explicit");
  assert.equal(harness.capability.forbiddenAccesses, 0);
});

test("mixed Thai and English normalization preserves representative behavior", () => {
  const cases = [
    [
      `AI \u0E41\u0E25\u0E30 ${thaiText}`,
      `ai-\u0E41\u0E25\u0E30-${thaiText.replace(" ", "-")}`,
    ],
    [thaiText, thaiText.replace(" ", "-")],
    ["AI & news", "ai-news"],
  ] as const;
  for (const [input, expected] of cases)
    assert.equal(slugifyTag(input), expected);
  assert.match(source("./article-detail-handler.ts"), /\\u0E01-\\u0E59/);
  assert.doesNotMatch(
    source("./article-detail-handler.ts"),
    /[\u00C3\u00C2\uFFFD]/,
  );
});
