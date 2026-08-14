import { Router, type IRouter, type Request } from "express";
import crypto from "node:crypto";
import { collection, db, doc, getDocs, limit, query, setDoc, where } from "@workspace/db";
import { IngestWebhookBody } from "@workspace/api-zod";
import { logger } from "../lib/logger";
import { categoryNameFromSlug, normalizeCategorySlug } from "../lib/category-normalization";
import { hasExportApiAccess, type ExportKeyEnvironment } from "../lib/export-api-auth";

const router: IRouter = Router();

function md5(value: string): string {
  return crypto.createHash("md5").update(value).digest("hex");
}

function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9ก-๙\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

  return slug || "article";
}

export function hasWebhookAccess(req: Request, environment?: ExportKeyEnvironment): boolean {
  return hasExportApiAccess(req, "required", environment);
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

router.use((req, res, next) => {
  if (!hasWebhookAccess(req)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  next();
});

router.post("/", async (req, res): Promise<void> => {
  const parsed = IngestWebhookBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const body = parsed.data;
    const now = new Date().toISOString();
    const articleRef = doc(collection(db, "articles"));
    const slug = `${slugify(body.title)}-${md5(body.title).slice(0, 6)}`;
    const tags = (body.tags ?? [])
      .map((tag) => tag.trim())
      .filter(Boolean)
      .map((tag) => ({
        name: tag,
        slug: slugify(tag),
      }))
      .filter((tag) => tag.slug);
    const categoryId = await findOrCreateCategoryId(body.categorySlug);

    const articleData = {
      id: articleRef.id,
      title: body.title,
      slug,
      summary: body.summary,
      content: body.content,
      contentType: "news",
      contentFormat: "plain",
      authorName: "Agent2Day Editorial Team",
      imageUrl: body.imageUrl ?? null,
      audioUrl: body.audioUrl ?? null,
      categoryId,
      tags,
      tagSlugs: tags.map((tag) => tag.slug),
      status: "published",
      processingStatus: "completed",
      viewCount: 0,
      sourceUrl: body.sourceUrl,
      sourceTitle: body.sourceTitle,
      sourceHash: md5(body.sourceUrl),
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    };

    await setDoc(articleRef, articleData);

    res.status(201).json({
      success: true,
      articleId: articleRef.id,
      slug,
    });
  } catch (err) {
    logger.error({ err }, "Failed to ingest article from webhook");
    res.status(500).json({ error: "Failed to ingest article" });
  }
});

export default router;
