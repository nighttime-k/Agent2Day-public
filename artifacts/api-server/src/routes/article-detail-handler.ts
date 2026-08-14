import { type Request, type Response } from "express";
import { GetArticleParams } from "@workspace/api-zod";
import { isPubliclyPublished } from "@workspace/article-presentation";

export type ArticleDetailRecord = Record<string, any>;

export type ArticleLookupSnapshot = {
  id: string;
  exists(): boolean;
  data(): ArticleDetailRecord | undefined;
};

export type ArticleLookupResult = {
  id: string;
  snap: ArticleLookupSnapshot;
};

export type ArticleDetailDocument = {
  id: string;
  data(): ArticleDetailRecord;
};

export type ArticleDetailReads = {
  getById: (id: string) => Promise<ArticleLookupSnapshot>;
  findByCurrentSlug: (slug: string) => Promise<ArticleLookupResult | null>;
  findByHistoricalSlug: (slug: string) => Promise<ArticleLookupResult | null>;
  getCategories: () => Promise<ArticleDetailDocument[]>;
  getAffiliateItems: () => Promise<ArticleDetailDocument[]>;
};

export type ArticleLookupDependencies = Pick<
  ArticleDetailReads,
  "getById" | "findByCurrentSlug" | "findByHistoricalSlug"
>;

export type ArticleDetailDependencies = {
  reads: ArticleDetailReads;
  isAdminRequest: (req: Request) => Promise<boolean>;
  logError?: (payload: unknown, message: string) => void;
};

export function slugifyTag(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0E01-\u0E59\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function getArticleTagSlugs(article: ArticleDetailRecord): string[] {
  const explicitSlugs = Array.isArray(article.tagSlugs) ? article.tagSlugs : [];
  const tagObjects = Array.isArray(article.tags) ? article.tags : [];
  const tagSlugs = tagObjects
    .map((tag: any) => tag?.slug ?? tag?.name)
    .filter(Boolean)
    .map((tag: string) => slugifyTag(tag));

  return Array.from(
    new Set(
      [...explicitSlugs, ...tagSlugs]
        .map((tag) => slugifyTag(String(tag)))
        .filter(Boolean),
    ),
  );
}

function getContentType(article: ArticleDetailRecord): "news" | "deep_dive" {
  return article?.contentType === "deep_dive" ? "deep_dive" : "news";
}

export async function resolveArticleByIdentifier(
  identifier: string,
  reads: Pick<
    ArticleDetailReads,
    "getById" | "findByCurrentSlug" | "findByHistoricalSlug"
  >,
): Promise<ArticleLookupResult | null> {
  const directSnap = await reads.getById(identifier);
  if (directSnap.exists()) return { id: directSnap.id, snap: directSnap };

  const currentSlugResult = await reads.findByCurrentSlug(identifier);
  if (currentSlugResult?.snap.exists()) return currentSlugResult;

  const historicalSlugResult = await reads.findByHistoricalSlug(identifier);
  if (historicalSlugResult?.snap.exists()) return historicalSlugResult;

  return null;
}

export function createArticleDetailHandler(
  dependencies: ArticleDetailDependencies,
): (req: Request, res: Response) => Promise<void> {
  const logError = dependencies.logError ?? (() => undefined);

  return async (req, res): Promise<void> => {
    const params = GetArticleParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    try {
      const result = await resolveArticleByIdentifier(
        String(params.data.id),
        dependencies.reads,
      );
      if (!result) {
        res.status(404).json({ error: "Article not found" });
        return;
      }

      const snap = result.snap;
      const data = snap.data() ?? {};
      const categoryDocs = await dependencies.reads.getCategories();
      const categoriesById = new Map(
        categoryDocs.map((document) => [document.id, document.data()]),
      );
      const category = categoriesById.get(data.categoryId) ?? {};

      const article = {
        id: result.id,
        ...data,
        contentType: getContentType(data),
        categoryName: category.name || null,
        categorySlug: category.slug || slugifyTag(String(category.name ?? "")),
      } as ArticleDetailRecord;

      const isAdmin = await dependencies.isAdminRequest(req);
      if (!isAdmin && !isPubliclyPublished(article)) {
        res.status(404).json({ error: "Article not found" });
        return;
      }

      if (!isAdmin) {
        delete article.longFormDraft;
      }

      try {
        const affiliateDocs = await dependencies.reads.getAffiliateItems();
        const articleTagSlugs = getArticleTagSlugs(article);
        const articleTagNames = (
          Array.isArray(article.tags) ? article.tags : []
        )
          .map((tag: any) =>
            (typeof tag === "string" ? tag : (tag?.name ?? "")).toLowerCase(),
          )
          .filter(Boolean);

        article.affiliateLinks = affiliateDocs
          .map((document) => ({ id: document.id, ...document.data() }))
          .filter((affiliate: any) => {
            if (!affiliate.isActive) return false;
            const keywords: string[] = Array.isArray(affiliate.keywords)
              ? affiliate.keywords
              : [];
            return keywords.some((keyword) => {
              const normalizedKeyword = keyword.toLowerCase().trim();
              return (
                articleTagSlugs.some(
                  (slug) =>
                    slug.includes(normalizedKeyword) ||
                    normalizedKeyword.includes(slug),
                ) ||
                articleTagNames.some(
                  (name) =>
                    name.includes(normalizedKeyword) ||
                    normalizedKeyword.includes(name),
                )
              );
            });
          })
          .map((affiliate: any) => ({
            id: affiliate.id,
            name: affiliate.name,
            url: `/api/affiliates/${affiliate.id}/redirect`,
            logoUrl: affiliate.logoUrl || null,
            description: affiliate.description || null,
          }));
      } catch {
        article.affiliateLinks = [];
      }

      res.json(article);
    } catch (err) {
      logError({ err }, "Failed to fetch article details");
      res.status(500).json({ error: "Failed to fetch article details" });
    }
  };
}
