import { z } from "zod";

const NullableString = z.string().trim().nullable().optional();
const PublicContentType = z.enum(["news", "deep_dive"]);
const PublicContentFormat = z.enum(["plain", "markdown"]);

export const PublicArticleCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
});

export const PublicArticleTagSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
});

/** The deliberately small article shape allowed to cross the public server boundary. */
export const PublicArticleDtoSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  seoTitle: z.string().nullable(),
  summary: z.string(),
  metaDescription: z.string().nullable(),
  content: z.string(),
  contentType: PublicContentType,
  contentFormat: PublicContentFormat,
  authorName: z.string(),
  imageUrl: z.string().nullable(),
  audioUrl: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  sourceTitle: z.string().nullable(),
  publishedAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
  estimatedReadMinutes: z.number().int().positive().nullable(),
  category: PublicArticleCategorySchema.nullable(),
  tags: z.array(PublicArticleTagSchema),
});

const PublicArticleApiRecordSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  seoTitle: NullableString,
  summary: z.string().trim().default(""),
  metaDescription: NullableString,
  content: z.string().default(""),
  contentType: PublicContentType.default("news"),
  contentFormat: PublicContentFormat.optional(),
  authorName: z.string().trim().optional(),
  imageUrl: NullableString,
  audioUrl: NullableString,
  sourceUrl: NullableString,
  sourceTitle: NullableString,
  publishedAt: NullableString,
  updatedAt: NullableString,
  estimatedReadMinutes: z.number().int().positive().nullable().optional(),
  categoryId: NullableString,
  categoryName: NullableString,
  categorySlug: NullableString,
  tags: z.array(z.union([
    z.string().trim().min(1).transform((value) => ({ name: value, slug: value })),
    PublicArticleTagSchema,
  ])).default([]),
  status: z.literal("published"),
}).transform((article) => PublicArticleDtoSchema.parse({
  id: article.id,
  slug: article.slug,
  title: article.title,
  seoTitle: article.seoTitle ?? null,
  summary: article.summary,
  metaDescription: article.metaDescription ?? null,
  content: article.content,
  contentType: article.contentType,
  contentFormat: article.contentFormat ?? (article.contentType === "deep_dive" ? "markdown" : "plain"),
  authorName: article.authorName || "Agent2Day Editorial Team",
  imageUrl: article.imageUrl ?? null,
  audioUrl: article.audioUrl ?? null,
  sourceUrl: article.sourceUrl ?? null,
  sourceTitle: article.sourceTitle ?? null,
  publishedAt: article.publishedAt ?? null,
  updatedAt: article.updatedAt ?? null,
  estimatedReadMinutes: article.estimatedReadMinutes ?? null,
  category: article.categoryId && article.categoryName && article.categorySlug
    ? { id: article.categoryId, name: article.categoryName, slug: article.categorySlug }
    : null,
  tags: article.tags,
}));

export const PublicArticleApiResponseSchema = PublicArticleApiRecordSchema;

export const PublicArticleListApiResponseSchema = z.object({
  articles: z.array(PublicArticleApiRecordSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
});

export const PublicCategoryDtoSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
  description: z.string(),
  articleCount: z.number().int().nonnegative(),
});

export const PublicCategoriesApiResponseSchema = z.array(z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
  description: z.string().default(""),
  articleCount: z.number().int().nonnegative().default(0),
}).transform((category) => PublicCategoryDtoSchema.parse(category)));

export type PublicArticleDto = z.infer<typeof PublicArticleDtoSchema>;
export type PublicCategoryDto = z.infer<typeof PublicCategoryDtoSchema>;

// Health
export const HealthCheckResponse = z.object({
  status: z.string(),
});

// Category
export const CreateCategoryBody = z.object({
  name: z.string(),
  slug: z.string().optional(),
  slugSet: z.string().optional(),
  description: z.string().optional(),
});

// Affiliate
export const CreateAffiliateBody = z.object({
  name: z.string(),
  url: z.string().url(),
  logoUrl: z.string().optional(),
  description: z.string().optional(),
  keywords: z.array(z.string()).optional(),
  commission: z.string().optional(),
});

export const UpdateAffiliateParams = z.object({
  id: z.string(),
});

export const UpdateAffiliateBody = z.object({
  name: z.string().optional(),
  url: z.string().url().optional(),
  logoUrl: z.string().optional(),
  description: z.string().optional(),
  keywords: z.array(z.string()).optional(),
  commission: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const DeleteAffiliateParams = z.object({
  id: z.string(),
});

export const ClickAffiliateParams = z.object({
  id: z.string(),
});

// Public Analytics
export const CreateReadingMetricBody = z.object({
  articleId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  articleTitle: z.string().trim().max(200).optional(),
  duration: z.coerce.number().int().min(1).max(86400),
});

// Ads
export const AdTypeSchema = z.enum(["banner", "social_bar", "popunder", "adsense_loader", "custom"]);

export const CreateAdBody = z.object({
  name: z.string(),
  provider: z.string(),
  placement: z.string(),
  adType: AdTypeSchema.optional(),
  priority: z.coerce.number().int().min(0).max(1000).optional(),
  adCode: z.string().max(51200).optional(),
});

export const UpdateAdParams = z.object({
  id: z.string(),
});

export const UpdateAdBody = z.object({
  name: z.string().optional(),
  provider: z.string().optional(),
  placement: z.string().optional(),
  adType: AdTypeSchema.optional(),
  priority: z.coerce.number().int().min(0).max(1000).optional(),
  adCode: z.string().max(51200).optional(),
  isActive: z.boolean().optional(),
});

export const DeleteAdParams = z.object({
  id: z.string(),
});

// Ingest webhook
export const IngestWebhookBody = z.object({
  title: z.string().min(5),
  summary: z.string().min(10),
  content: z.string().min(50),
  sourceUrl: z.string().url(),
  sourceTitle: z.string(),
  imageUrl: z.string().url().nullable().optional(),
  audioUrl: z.string().url().nullable().optional(),
  categorySlug: z.string().optional().default("ai-news"),
  tags: z.array(z.string()).optional(),
});

export type IngestWebhookBodyType = z.infer<typeof IngestWebhookBody>;

// RSS Fetcher
export const FetchRssQueryParams = z.object({
  url: z.string().url(),
});

export const CreateRssPresetBody = z.object({
  name: z.string().trim().min(1).max(120),
  url: z.string().url(),
});

export const UpdateRssPresetParams = z.object({
  id: z.string(),
});

export const UpdateRssPresetBody = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  url: z.string().url().optional(),
});

export const DeleteRssPresetParams = z.object({
  id: z.string(),
});

// AI Playground
export const PlaygroundTextBody = z.object({
  provider: z.enum(["openrouter", "github", "gemini-paid", "gemini-free"]),
  modelName: z.string().trim().min(1).max(200),
  systemInstruction: z.string().max(12000).optional(),
  prompt: z.string().trim().min(1).max(50000),
  temperature: z.coerce.number().min(0).max(2).optional(),
  maxTokens: z.coerce.number().int().positive().max(16000).optional(),
});

export const PlaygroundImageBody = z.object({
  prompt: z.string().trim().min(1).max(8000),
  provider: z.enum(["openrouter"]).optional(),
  modelName: z.string().trim().min(1).max(200).optional(),
});

export const PlaygroundAudioBody = z.object({
  text: z.string().trim().min(1).max(12000),
  provider: z.enum(["gemini-paid", "gemini-free"]).optional(),
  modelName: z.string().trim().min(1).max(200).optional(),
  voiceName: z.string().trim().min(1).max(80).optional(),
});

export const PlaygroundMediaUploadBody = z.object({
  dataUrl: z.string().startsWith("data:").max(25_000_000),
  fileName: z.string().trim().min(1).max(240).optional(),
  mediaType: z.enum(["image", "audio"]),
});

// Articles
export const ListArticlesQueryParams = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().optional(),
  categoryId: z.string().nullable().optional(),
  tag: z.string().optional(),
  search: z.string().optional(),
  status: z.string().optional(),
  contentType: z.enum(["news", "deep_dive"]).optional(),
});

export const CheckArticleQueryParams = z.object({
  url: z.string().url(),
});

export const GetArticleParams = z.object({
  id: z.string(),
});

const ArticleTagBody = z.object({
  name: z.string().trim().min(1).max(80),
  slug: z.string().trim().min(1).max(100).optional(),
});

export const ArticleContentTypeSchema = z.enum(["news", "deep_dive"]);
export const ArticleContentFormatSchema = z.enum(["plain", "markdown"]);

export const CreateArticleBody = z.object({
  title: z.string().trim().min(1).max(240),
  summary: z.string().trim().max(1000).optional(),
  content: z.string().trim().min(1),
  categorySlug: z.string().trim().min(1).max(120).optional(),
  categoryId: z.string().trim().min(1).max(160).optional(),
  status: z.enum(["draft", "published"]).optional(),
  imageUrl: z.string().url().nullable().optional(),
  audioUrl: z.string().url().nullable().optional(),
  sourceUrl: z.string().url().nullable().optional(),
  sourceTitle: z.string().trim().max(240).optional(),
  publishedAt: z.string().optional(),
  tags: z.array(z.union([z.string().trim().min(1).max(80), ArticleTagBody])).optional(),
  contentType: ArticleContentTypeSchema.optional(),
  contentFormat: ArticleContentFormatSchema.optional(),
  authorName: z.string().trim().min(1).max(160).optional(),
  seoTitle: z.string().trim().max(240).optional(),
  metaDescription: z.string().trim().max(320).optional(),
});

export const UpdateArticleParams = z.object({
  id: z.string(),
});

export const UpdateArticleBody = z.object({
  title: z.string().optional(),
  summary: z.string().optional(),
  content: z.string().optional(),
  categoryId: z.string().optional(),
  categorySlug: z.string().optional(),
  status: z.string().optional(),
  imageUrl: z.string().nullable().optional(),
  audioUrl: z.string().nullable().optional(),
  sourceUrl: z.string().url().nullable().optional(),
  sourceTitle: z.string().optional(),
  publishedAt: z.string().optional(),
  tags: z.array(z.object({
    name: z.string(),
    slug: z.string(),
  })).optional(),
  tagSlugs: z.array(z.string()).optional(),
  contentType: ArticleContentTypeSchema.optional(),
  contentFormat: ArticleContentFormatSchema.optional(),
  authorName: z.string().trim().min(1).max(160).optional(),
  seoTitle: z.string().trim().max(240).optional(),
  metaDescription: z.string().trim().max(320).optional(),
});

export const GroundedLongFormDraftBody = z.object({
  provider: z.enum(["openrouter", "github", "gemini-paid", "gemini-free"]),
  modelName: z.string().trim().min(1).max(200),
  sourceUrl: z.string().url(),
  sourceTitle: z.string().trim().max(240).optional(),
  currentTitle: z.string().trim().max(240).optional(),
  maxTokens: z.coerce.number().int().min(1200).max(12000).optional(),
});

export const SaveLongFormDraftBody = z.object({
  title: z.string().trim().min(1).max(240),
  summary: z.string().trim().max(1000).optional(),
  content: z.string().trim().min(1),
  categorySlug: z.string().trim().min(1).max(120).optional(),
  imageUrl: z.string().url().nullable().optional(),
  audioUrl: z.string().url().nullable().optional(),
  sourceUrl: z.string().url().nullable().optional(),
  sourceTitle: z.string().trim().max(240).optional(),
  tags: z.array(ArticleTagBody).optional(),
  tagSlugs: z.array(z.string().trim().min(1).max(100)).optional(),
  authorName: z.string().trim().min(1).max(160).optional(),
  seoTitle: z.string().trim().max(240).optional(),
  metaDescription: z.string().trim().max(320).optional(),
  contentFormat: ArticleContentFormatSchema.optional(),
});

export const DeleteArticleParams = z.object({
  id: z.string(),
});

// Export API
export const ExportArticlesQueryParams = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(50).optional(),
  categoryId: z.string().nullable().optional(),
  tag: z.string().optional(),
  since: z.string().datetime().optional(),
  includeContent: z.enum(["true", "false", "1", "0"]).optional(),
  includeMedia: z.enum(["true", "false", "1", "0"]).optional(),
});

export const ExportArticleParams = z.object({
  id: z.string(),
});
