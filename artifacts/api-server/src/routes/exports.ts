import { Router, type IRouter, type Request } from "express";
import { collection, db, doc, getDoc, getDocs } from "@workspace/db";
import { ExportArticleParams, ExportArticlesQueryParams } from "@workspace/api-zod";
import {
  getCanonicalArticlePath,
  isPubliclyPublished,
  resolveCanonicalSiteOrigin,
} from "@workspace/article-presentation";
import { logger } from "../lib/logger";
import { normalizeCategorySlug } from "../lib/category-normalization";
import { hasExportApiAccess, type ExportKeyEnvironment } from "../lib/export-api-auth";

const router: IRouter = Router();

function slugifyTag(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9ก-๙\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function isEnabledFlag(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) return defaultValue;
  return value === "true" || value === "1";
}

function getBaseUrl(): string {
  return resolveCanonicalSiteOrigin({
    nodeEnv: process.env.NODE_ENV,
    appUrl: process.env.APP_URL,
  });
}

function getArticleTagSlugs(article: any): string[] {
  const explicitSlugs = Array.isArray(article.tagSlugs) ? article.tagSlugs : [];
  const tags = Array.isArray(article.tags) ? article.tags : [];
  const tagSlugs = tags
    .map((tag: any) => tag?.slug ?? tag?.name)
    .filter(Boolean)
    .map((tag: string) => slugifyTag(tag));

  return Array.from(new Set([...explicitSlugs, ...tagSlugs].map((tag) => slugifyTag(String(tag))).filter(Boolean)));
}

export function requireExportAccess(req: Request, environment?: ExportKeyEnvironment): boolean {
  return hasExportApiAccess(req, "optional", environment);
}

function toExportArticle(article: any, options: { baseUrl: string; includeContent: boolean; includeMedia: boolean }) {
  const canonicalPath = getCanonicalArticlePath(article);
  if (!canonicalPath) throw new Error(`Article ${article.id} has no canonical public path`);
  const shareUrl = `${options.baseUrl}${canonicalPath}`;
  const tags = Array.isArray(article.tags) ? article.tags : [];

  return {
    id: article.id,
    title: article.title ?? "",
    slug: article.slug,
    summary: article.summary ?? "",
    content: options.includeContent ? (article.content ?? "") : undefined,
    contentType: article.contentType === "deep_dive" ? "deep_dive" : "news",
    contentFormat: article.contentFormat ?? (article.contentType === "deep_dive" ? "markdown" : "plain"),
    authorName: article.authorName ?? "Agent2Day Editorial Team",
    status: article.status,
    publishedAt: article.publishedAt ?? null,
    updatedAt: article.updatedAt ?? null,
    category: article.categoryName
      ? {
          id: article.categoryId ?? null,
          name: article.categoryName,
          slug: article.categorySlug ?? null,
        }
      : null,
    tags,
    tagSlugs: getArticleTagSlugs(article),
    media: options.includeMedia
      ? {
          imageUrl: article.imageUrl ?? null,
          imagePrompt: article.imagePrompt ?? null,
          audioUrl: article.audioUrl ?? null,
        }
      : undefined,
    source: {
      url: article.sourceUrl ?? null,
      title: article.sourceTitle ?? null,
    },
    metrics: {
      viewCount: article.viewCount ?? 0,
    },
    links: {
      web: shareUrl,
      api: `${options.baseUrl}/api/export/articles/${article.id}`,
    },
  };
}

async function getCategoryMaps() {
  const catSnap = await getDocs(collection(db, "categories"));
  return {
    names: new Map(catSnap.docs.map((d) => [d.id, d.data().name])),
    slugs: new Map(catSnap.docs.map((d) => [d.id, d.data().slug])),
  };
}

router.use("/export", (req, res, next) => {
  if (!requireExportAccess(req)) {
    res.status(401).json({ error: "Invalid export API key" });
    return;
  }

  next();
});

router.get("/export/articles", async (req, res): Promise<void> => {
  const parsed = ExportArticlesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const { page, limit, categoryId, tag, since, includeContent, includeMedia } = parsed.data;
    const limitVal = limit ?? 10;
    const offset = ((page ?? 1) - 1) * limitVal;
    const includeContentVal = isEnabledFlag(includeContent, true);
    const includeMediaVal = isEnabledFlag(includeMedia, true);
    const sinceTime = since ? new Date(since).getTime() : null;
    const categoryMaps = await getCategoryMaps();

    const artSnap = await getDocs(collection(db, "articles"));
    let articles = artSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
      categoryName: categoryMaps.names.get(d.data().categoryId) || null,
      categorySlug: categoryMaps.slugs.get(d.data().categoryId) || null,
    })) as any[];

    const now = new Date();
    articles = articles.filter((article) => isPubliclyPublished(article, now) && getCanonicalArticlePath(article));

    if (categoryId) {
      const categoryFilter = String(categoryId);
      const categorySlugFilter = normalizeCategorySlug(categoryFilter);
      articles = articles.filter((article) =>
        article.categoryId === categoryFilter ||
        article.categoryName === categoryFilter ||
        article.categorySlug === categorySlugFilter
      );
    }

    if (tag) {
      const tagFilter = slugifyTag(tag);
      articles = articles.filter((article) => getArticleTagSlugs(article).includes(tagFilter));
    }

    if (sinceTime !== null) {
      articles = articles.filter((article) => {
        const publishedTime = article.publishedAt ? new Date(article.publishedAt).getTime() : 0;
        return publishedTime > sinceTime;
      });
    }

    articles.sort((a, b) => {
      const dateA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const dateB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return dateB - dateA;
    });

    const total = articles.length;
    const paginated = articles.slice(offset, offset + limitVal);
    const baseUrl = getBaseUrl();

    res.json({
      exportedAt: new Date().toISOString(),
      total,
      page: page ?? 1,
      limit: limitVal,
      articles: paginated.map((article) =>
        toExportArticle(article, {
          baseUrl,
          includeContent: includeContentVal,
          includeMedia: includeMediaVal,
        }),
      ),
    });
  } catch (err) {
    logger.error({ err }, "Failed to export articles");
    res.status(500).json({ error: "Failed to export articles" });
  }
});

router.get("/export/articles/:id", async (req, res): Promise<void> => {
  const parsed = ExportArticleParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const articleRef = doc(db, "articles", parsed.data.id);
    const articleSnap = await getDoc(articleRef);
    if (!articleSnap.exists()) {
      res.status(404).json({ error: "Article not found" });
      return;
    }

    const article = { id: articleSnap.id, ...articleSnap.data() } as any;
    if (!isPubliclyPublished(article) || !getCanonicalArticlePath(article)) {
      res.status(404).json({ error: "Article not found" });
      return;
    }

    const categoryMaps = await getCategoryMaps();
    article.categoryName = categoryMaps.names.get(article.categoryId) || null;
    article.categorySlug = categoryMaps.slugs.get(article.categoryId) || null;

    res.json({
      exportedAt: new Date().toISOString(),
      article: toExportArticle(article, {
        baseUrl: getBaseUrl(),
        includeContent: true,
        includeMedia: true,
      }),
    });
  } catch (err) {
    logger.error({ err }, "Failed to export article");
    res.status(500).json({ error: "Failed to export article" });
  }
});

export default router;
