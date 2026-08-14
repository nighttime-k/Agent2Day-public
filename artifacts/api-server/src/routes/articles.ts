import { Router, type IRouter, type Request } from "express";
import crypto from "node:crypto";
import { collection, db, doc, getDoc, getDocs, limit, query, setDoc, updateDoc, uploadMediaToStorage, where } from "@workspace/db";
import {
  CheckArticleQueryParams,
  CreateArticleBody,
  ListArticlesQueryParams,
  SaveLongFormDraftBody,
  UpdateArticleParams,
  UpdateArticleBody,
  DeleteArticleParams,
} from "@workspace/api-zod";
import { isPubliclyPublished } from "@workspace/article-presentation";
import { logger } from "../lib/logger";
import { requireAdmin, isAdminRequest } from "../lib/admin-auth";
import { categoryNameFromSlug, DEFAULT_CATEGORY_SLUG, normalizeCategorySlug } from "../lib/category-normalization";
import { hasExportApiAccess, type ExportKeyEnvironment } from "../lib/export-api-auth";
import { createProductionArticleDetailHandler } from "./article-detail-route";

const router: IRouter = Router();

function md5(value: string): string {
  return crypto.createHash("md5").update(value).digest("hex");
}

function slugifyTag(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9ก-๙\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function slugify(value: string): string {
  const slug = slugifyTag(value)
    .replace(/^-|-$/g, "")
    .slice(0, 80);

  return slug || "article";
}

function getArticleTagSlugs(article: any): string[] {
  const explicitSlugs = Array.isArray(article.tagSlugs) ? article.tagSlugs : [];
  const tagObjects = Array.isArray(article.tags) ? article.tags : [];
  const tagSlugs = tagObjects
    .map((tag: any) => tag?.slug ?? tag?.name)
    .filter(Boolean)
    .map((tag: string) => slugifyTag(tag));

  return Array.from(new Set([...explicitSlugs, ...tagSlugs].map((tag) => slugifyTag(String(tag))).filter(Boolean)));
}

async function findOrCreateCategoryId(categorySlug: string): Promise<string | null> {
  const cleanSlug = normalizeCategorySlug(categorySlug);
  const categoryQuery = query(collection(db, "categories"), where("slug", "==", cleanSlug), limit(1));
  const categorySnap = await getDocs(categoryQuery);

  if (!categorySnap.empty) {
    return categorySnap.docs[0].id;
  }

  const categoryRef = doc(collection(db, "categories"));
  await setDoc(categoryRef, {
    id: categoryRef.id,
    name: categoryNameFromSlug(cleanSlug),
    slug: cleanSlug,
    description: "",
    createdAt: new Date().toISOString(),
  });

  return categoryRef.id;
}

function normalizeCreateTags(input: Array<string | { name?: string; slug?: string }> | undefined) {
  return (input ?? [])
    .map((tag) => {
      const name = typeof tag === "string" ? tag.trim() : (tag.name ?? "").trim();
      const slug = slugifyTag(typeof tag === "string" ? name : tag.slug ?? name);
      return { name, slug };
    })
    .filter((tag) => tag.name && tag.slug);
}

function createSummary(content: string): string {
  const compact = content
    .replace(/[#>*_`-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return compact.slice(0, 260);
}

function getContentType(article: any): "news" | "deep_dive" {
  return article?.contentType === "deep_dive" ? "deep_dive" : "news";
}

function estimateReadMinutes(content: string): number {
  const plainText = content
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[[^\]]+\]\([^)]*\)/g, " ")
    .replace(/[#>*_`~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const latinWordCount = (plainText.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length;
  const thaiCharacterCount = (plainText.match(/[ก-๙]/g) ?? []).length;
  const equivalentWords = latinWordCount + thaiCharacterCount / 4;
  return Math.max(1, Math.ceil(equivalentWords / 220));
}

export function hasN8nReadAccess(req: Request, environment?: ExportKeyEnvironment): boolean {
  return hasExportApiAccess(req, "optional", environment);
}

router.get("/articles", async (req, res): Promise<void> => {
  try {
    const queryParams = Object.fromEntries(
      Object.entries(req.query).filter(([, v]) => v !== "null" && v !== "undefined")
    );
    const parsed = ListArticlesQueryParams.safeParse(queryParams);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const { page, limit, categoryId, search, status, tag, contentType } = parsed.data;
    const limitVal = limit ?? 12;
    const offset = ((page ?? 1) - 1) * limitVal;

    const catSnap = await getDocs(collection(db, "categories"));
    const catsMap = new Map(catSnap.docs.map(d => [d.id, d.data().name]));
    const catsSlugMap = new Map(catSnap.docs.map(d => [d.id, d.data().slug]));

    const artSnap = await getDocs(collection(db, "articles"));
    let articlesList = artSnap.docs.map(d => ({
      id: d.id,
      ...d.data(),
      categoryName: catsMap.get(d.data().categoryId) || null,
      categorySlug: catsSlugMap.get(d.data().categoryId) || null,
    })) as any[];

    const isAdmin = await isAdminRequest(req);

    // Exclude soft-deleted articles by default
    articlesList = articlesList.filter(a => a.status !== "deleted");

    // Public users can only see content whose publication time has arrived.
    if (!isAdmin) {
      const now = new Date();
      articlesList = articlesList.filter((article) => isPubliclyPublished(article, now));
      articlesList = articlesList.map(({ longFormDraft: _draft, longFormDraftUpdatedAt: _draftUpdatedAt, ...article }) => article);
    } else if (status) {
      articlesList = articlesList.filter(a => a.status === status);
    }

    if (categoryId != null) {
      const categoryFilter = String(categoryId);
      const categorySlugFilter = normalizeCategorySlug(categoryFilter);
      articlesList = articlesList.filter(a =>
        a.categoryId === categoryFilter ||
        a.categoryName === categoryFilter ||
        a.categorySlug === categorySlugFilter
      );
    }
    if (status) {
      articlesList = articlesList.filter(a => a.status === status);
    }
    if (tag) {
      const tagFilter = slugifyTag(tag);
      articlesList = articlesList.filter(a => getArticleTagSlugs(a).includes(tagFilter));
    }
    if (contentType) {
      articlesList = articlesList.filter((article) => getContentType(article) === contentType);
    }
    if (search) {
      const s = search.toLowerCase();
      articlesList = articlesList.filter(a =>
        (a.title && a.title.toLowerCase().includes(s)) ||
        (a.summary && a.summary.toLowerCase().includes(s)) ||
        (Array.isArray(a.tags) && a.tags.some((tag: any) => tag?.name?.toLowerCase().includes(s)))
      );
    }

    articlesList.sort((a, b) => {
      const da = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const dbVal = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return dbVal - da;
    });

    const total = articlesList.length;
    const paginated = articlesList.slice(offset, offset + limitVal);

    res.json({
      articles: paginated,
      total,
      page: page ?? 1,
      limit: limitVal,
    });
  } catch (err) {
    logger.error({ err }, "Failed to fetch articles");
    res.status(500).json({ error: "Failed to fetch articles" });
  }
});

router.get("/articles/featured", async (req, res): Promise<void> => {
  try {
    const limitRaw = req.query.limit ? Number(req.query.limit) : 5;

    const catSnap = await getDocs(collection(db, "categories"));
    const catsMap = new Map(catSnap.docs.map(d => [d.id, d.data().name]));

    const artSnap = await getDocs(collection(db, "articles"));
    let articlesList = artSnap.docs.map(d => ({
      id: d.id,
      ...d.data(),
      categoryName: catsMap.get(d.data().categoryId) || null
    })) as any[];

    const now = new Date();
    articlesList = articlesList.filter(
      (article) => isPubliclyPublished(article, now) && getContentType(article) === "news",
    );

    articlesList.sort((a, b) => {
      const viewsA = a.viewCount ?? 0;
      const viewsB = b.viewCount ?? 0;
      if (viewsB !== viewsA) return viewsB - viewsA;

      const dateA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const dateB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return dateB - dateA;
    });

    res.json(articlesList.slice(0, limitRaw).map(({ longFormDraft: _draft, longFormDraftUpdatedAt: _draftUpdatedAt, ...article }) => article));
  } catch (err) {
    logger.error({ err }, "Failed to fetch featured articles");
    res.status(500).json({ error: "Failed to fetch featured articles" });
  }
});

router.post("/articles", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateArticleBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const body = parsed.data;
    const now = new Date().toISOString();
    const articleRef = doc(collection(db, "articles"));
    const tags = normalizeCreateTags(body.tags);
    const categoryId = body.categoryId ?? (await findOrCreateCategoryId(body.categorySlug ?? DEFAULT_CATEGORY_SLUG));
    const publishedAt = body.status === "draft" ? body.publishedAt ?? null : body.publishedAt ?? now;
    const slug = `${slugify(body.title)}-${md5(`${body.title}:${now}`).slice(0, 6)}`;

    const articleData = {
      id: articleRef.id,
      title: body.title,
      slug,
      summary: body.summary?.trim() || createSummary(body.content),
      content: body.content,
      contentType: body.contentType ?? "news",
      contentFormat: body.contentFormat ?? (body.contentType === "deep_dive" ? "markdown" : "plain"),
      authorName: body.authorName ?? "Agent2Day Editorial Team",
      seoTitle: body.seoTitle?.trim() || null,
      metaDescription: body.metaDescription?.trim() || null,
      estimatedReadMinutes: estimateReadMinutes(body.content),
      imageUrl: body.imageUrl ?? null,
      audioUrl: body.audioUrl ?? null,
      categoryId,
      tags,
      tagSlugs: tags.map((tag) => tag.slug),
      status: body.status ?? "published",
      processingStatus: "completed",
      viewCount: 0,
      sourceUrl: body.sourceUrl ?? null,
      sourceTitle: body.sourceTitle ?? body.title,
      sourceHash: body.sourceUrl ? md5(body.sourceUrl) : null,
      createdAt: now,
      updatedAt: now,
      publishedAt,
      longFormDraft: null,
    };

    await setDoc(articleRef, articleData);
    res.status(201).json({ ...articleData, categoryName: null });
  } catch (err) {
    logger.error({ err }, "Failed to create article");
    res.status(500).json({ error: "Failed to create article" });
  }
});

router.get("/articles/check", async (req, res): Promise<void> => {
  if (!hasN8nReadAccess(req)) {
    res.status(401).json({ error: "Invalid API key" });
    return;
  }

  const parsed = CheckArticleQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const snap = await collection(db, "articles")
      .where("sourceUrl", "==", parsed.data.url)
      .limit(1)
      .select()
      .get();

    res.json({ exists: !snap.empty });
  } catch (err) {
    logger.error({ err }, "Failed to check article sourceUrl duplicate");
    res.status(500).json({ error: "Failed to check article duplicate" });
  }
});

router.get("/articles/stats", requireAdmin, async (_req, res): Promise<void> => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const catSnap = await getDocs(collection(db, "categories"));
    const catsMap = new Map(catSnap.docs.map(d => [d.id, d.data().name]));

    const artSnap = await getDocs(collection(db, "articles"));
    const articlesList = artSnap.docs.map(d => ({
      id: d.id,
      ...d.data(),
      categoryName: catsMap.get(d.data().categoryId) || null
    })) as any[];

    // Exclude soft-deleted articles from statistics
    const activeArticlesList = articlesList.filter(a => a.status !== "deleted");

    const totalArticles = activeArticlesList.length;
    const publishedToday = activeArticlesList.filter(a => a.status === "published" && a.publishedAt && new Date(a.publishedAt) >= today).length;
    const totalViews = activeArticlesList.reduce((sum, a) => sum + (a.viewCount ?? 0), 0);

    const categoryCounts: Record<string, { categoryId: string; categoryName: string; count: number }> = {};
    activeArticlesList.forEach(a => {
      if (a.categoryId) {
        const name = catsMap.get(a.categoryId) || "ไม่ระบุประเภท";
        if (!categoryCounts[a.categoryId]) {
          categoryCounts[a.categoryId] = {
            categoryId: a.categoryId,
            categoryName: name,
            count: 0
          };
        }
        categoryCounts[a.categoryId].count++;
      }
    });

    res.json({
      totalArticles,
      publishedToday,
      totalViews,
      byCategory: Object.values(categoryCounts),
    });
  } catch (err) {
    logger.error({ err }, "Failed to fetch stats");
    res.status(500).json({ error: "Failed to fetch stats" });
  }
});

router.get("/articles/:id", createProductionArticleDetailHandler());

router.patch("/articles/:id/long-form-draft", requireAdmin, async (req, res): Promise<void> => {
  const params = UpdateArticleParams.safeParse(req.params);
  const body = SaveLongFormDraftBody.safeParse(req.body ?? {});
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error.message : params.error.message });
    return;
  }

  try {
    const docRef = doc(db, "articles", String(params.data.id));
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      res.status(404).json({ error: "Article not found" });
      return;
    }

    const now = new Date().toISOString();
    const currentDraft = snap.data().longFormDraft as Record<string, unknown> | null | undefined;
    const longFormDraft = {
      ...body.data,
      contentFormat: body.data.contentFormat ?? "markdown",
      contentType: "deep_dive",
      estimatedReadMinutes: estimateReadMinutes(body.data.content),
      createdAt: currentDraft?.createdAt ?? now,
      updatedAt: now,
    };

    await updateDoc(docRef, {
      longFormDraft,
      longFormDraftUpdatedAt: now,
    });
    res.json({ articleId: docRef.id, longFormDraft });
  } catch (err) {
    logger.error({ err, id: params.data.id }, "Failed to save long-form conversion draft");
    res.status(500).json({ error: "บันทึกร่างบทความยาวไม่สำเร็จ" });
  }
});

router.patch("/articles/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = UpdateArticleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = UpdateArticleBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (body.data.title !== undefined) updateData.title = body.data.title;
  if (body.data.summary !== undefined) updateData.summary = body.data.summary;
  if (body.data.content !== undefined) {
    updateData.content = body.data.content;
    updateData.estimatedReadMinutes = estimateReadMinutes(body.data.content);
  }
  if (body.data.status !== undefined) updateData.status = body.data.status;
  if (body.data.publishedAt !== undefined) updateData.publishedAt = body.data.publishedAt;
  if (body.data.categoryId !== undefined) updateData.categoryId = body.data.categoryId;
  if (body.data.categorySlug !== undefined && body.data.categoryId === undefined) {
    updateData.categoryId = await findOrCreateCategoryId(body.data.categorySlug);
  }
  if (body.data.sourceUrl !== undefined) updateData.sourceUrl = body.data.sourceUrl;
  if (body.data.sourceTitle !== undefined) updateData.sourceTitle = body.data.sourceTitle;
  if (body.data.tags !== undefined) updateData.tags = body.data.tags;
  if (body.data.tagSlugs !== undefined) updateData.tagSlugs = body.data.tagSlugs;
  if (body.data.contentType !== undefined) updateData.contentType = body.data.contentType;
  if (body.data.contentFormat !== undefined) updateData.contentFormat = body.data.contentFormat;
  if (body.data.authorName !== undefined) updateData.authorName = body.data.authorName;
  if (body.data.seoTitle !== undefined) updateData.seoTitle = body.data.seoTitle || null;
  if (body.data.metaDescription !== undefined) updateData.metaDescription = body.data.metaDescription || null;
  // Handle manual image updates / base64 image uploads from dashboard
  let finalImageUrl = body.data.imageUrl;
  if (body.data.imageUrl && body.data.imageUrl.startsWith("data:image/")) {
    try {
      const uploadedUrl = await uploadMediaToStorage(body.data.imageUrl, `articles/images/${params.data.id}.png`);
      if (uploadedUrl) {
        finalImageUrl = uploadedUrl;
      } else {
        res.status(400).json({ error: "Failed to upload manual image to Storage" });
        return;
      }
    } catch (uploadErr) {
      logger.error({ uploadErr, id: params.data.id }, "Failed to upload manual article image to Storage");
      res.status(500).json({ error: "Failed to upload image to Storage" });
      return;
    }
  }
  if (finalImageUrl !== undefined) updateData.imageUrl = finalImageUrl;

  // Handle manual audio updates / base64 audio uploads from dashboard
  let finalAudioUrl = body.data.audioUrl;
  if (body.data.audioUrl && body.data.audioUrl.startsWith("data:audio/")) {
    try {
      const match = body.data.audioUrl.match(/^data:audio\/([^;]+);base64,/);
      const ext = match ? match[1] : "wav";
      const uploadedUrl = await uploadMediaToStorage(body.data.audioUrl, `articles/audio/${params.data.id}.${ext}`);
      if (uploadedUrl) {
        finalAudioUrl = uploadedUrl;
      } else {
        res.status(400).json({ error: "Failed to upload manual audio to Storage" });
        return;
      }
    } catch (uploadErr) {
      logger.error({ uploadErr, id: params.data.id }, "Failed to upload manual article audio to Storage");
      res.status(500).json({ error: "Failed to upload audio to Storage" });
      return;
    }
  }
  if (finalAudioUrl !== undefined) updateData.audioUrl = finalAudioUrl;

  updateData.updatedAt = new Date().toISOString();

  try {
    const docRef = doc(db, "articles", String(params.data.id));
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      res.status(404).json({ error: "Article not found" });
      return;
    }

    const articleData = snap.data();
    if (body.data.status === "published" && !articleData.publishedAt && body.data.publishedAt === undefined) {
      updateData.publishedAt = new Date().toISOString();
    }
    if (body.data.contentType === "deep_dive" && getContentType(articleData) !== "deep_dive") {
      updateData.convertedAt = new Date().toISOString();
      updateData.convertedFromContentType = "news";
    }
    if (body.data.status === "published" && body.data.contentType === "deep_dive") {
      updateData.longFormDraft = null;
      updateData.longFormDraftUpdatedAt = null;
    }

    await updateDoc(docRef, updateData);
    const updatedModel = { ...articleData, ...updateData, id: docRef.id, categoryName: null };
    res.json(updatedModel);
  } catch (err) {
    logger.error({ err }, "Failed to update article");
    res.status(500).json({ error: "Failed to update article" });
  }
});

router.delete("/articles/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = DeleteArticleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    const docRef = doc(db, "articles", String(params.data.id));
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      res.status(404).json({ error: "Article not found" });
      return;
    }

    await updateDoc(docRef, { status: "deleted", updatedAt: new Date().toISOString() });
    res.sendStatus(204);
  } catch (err) {
    logger.error({ err }, "Failed to delete article");
    res.status(500).json({ error: "Failed to delete article" });
  }
});

export default router;
