import { Router, type IRouter, type NextFunction, type Request, type Response } from "express";
import { collection, db, doc, getDoc, getDocs, limit, query, where } from "@workspace/db";
import { GetArticleParams } from "@workspace/api-zod";
import {
  EDITORIAL_AUTHOR_NAME,
  SITE_NAME,
  escapeHtml,
  getArticleContentType,
  getCanonicalArticlePath,
  getCanonicalSlug,
  isPermanentlyRemoved,
  isPubliclyPublished,
  parseArticleBlocks,
  renderArticleBlocksToHtml,
  resolveCanonicalSiteOrigin,
  selectArticlePresentation,
  toAbsoluteHttpUrl,
  toIsoDate,
  type PresentableArticle,
} from "@workspace/article-presentation";
import { logger } from "../lib/logger";
import { renderRobotsTxt } from "../lib/robots";

const siteLanguage = "th-TH";
const siteNewsLanguage = "th";

export type ArticleMatch = "id" | "slug" | "historical";
export type SeoArticle = PresentableArticle & { id: string; [key: string]: unknown };

export interface SeoArticleResolution {
  article: any;
  matchedBy: ArticleMatch;
}

export interface SeoRepository {
  resolveArticle(identifier: string): Promise<SeoArticleResolution | null>;
  listArticles(): Promise<any[]>;
}

export interface CreateSeoRouterOptions {
  repository?: SeoRepository;
  siteOrigin?: string;
  now?: () => Date;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function escapeXml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeJsonForHtml(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function isBot(userAgent: string): boolean {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  return [
    "googlebot",
    "google-inspectiontool",
    "bingbot",
    "yandexbot",
    "baiduspider",
    "duckduckbot",
    "facebookexternalhit",
    "twitterbot",
    "linkedinbot",
    "slackbot",
    "redditbot",
    "pinterest",
    "applebot",
    "whatsapp",
    "telegrambot",
    "gptbot",
    "oai-searchbot",
    "chatgpt-user",
    "claudebot",
    "perplexitybot",
    "ccbot",
    "anthropic-ai",
    "bytespider",
    "cohere-ai",
  ].some((token) => ua.includes(token));
}

function toArticle(snapshot: { id: string; data(): unknown }): SeoArticle {
  const data = snapshot.data();
  return {
    ...((data && typeof data === "object" ? data : {}) as Record<string, unknown>),
    id: snapshot.id,
  } as SeoArticle;
}

async function enrichCategory(article: SeoArticle): Promise<SeoArticle> {
  const categoryId = stringValue(article.categoryId);
  if (!categoryId) return article;

  try {
    const categorySnapshot = await getDoc(doc(db, "categories", categoryId));
    if (!categorySnapshot.exists()) return article;
    const category = categorySnapshot.data() as Record<string, unknown>;
    return {
      ...article,
      categoryName: stringValue(category.name) || null,
      categorySlug: stringValue(category.slug) || null,
    };
  } catch (err) {
    logger.warn({ err, articleId: article.id, categoryId }, "Failed to enrich article category");
    return article;
  }
}

function isSafeDocumentId(identifier: string): boolean {
  return Boolean(identifier && identifier.length <= 1_500 && !identifier.includes("/"));
}

export function createFirestoreSeoRepository(): SeoRepository {
  async function resolveQuery(
    field: "slug" | "previousSlugs",
    operator: "==" | "array-contains",
    identifier: string,
    matchedBy: ArticleMatch,
  ): Promise<SeoArticleResolution | null> {
    const snapshot = await getDocs(
      query(collection(db, "articles"), where(field, operator, identifier), limit(1)),
    );
    if (snapshot.empty) return null;
    return { article: await enrichCategory(toArticle(snapshot.docs[0])), matchedBy };
  }

  return {
    async resolveArticle(identifier: string): Promise<SeoArticleResolution | null> {
      if (isSafeDocumentId(identifier)) {
        const directSnapshot = await getDoc(doc(db, "articles", identifier));
        if (directSnapshot.exists()) {
          return {
            article: await enrichCategory(toArticle({
              id: directSnapshot.id,
              data: () => directSnapshot.data(),
            })),
            matchedBy: "id",
          };
        }
      }

      const currentSlug = await resolveQuery("slug", "==", identifier, "slug");
      if (currentSlug) return currentSlug;

      // Historical redirects are opt-in and non-destructive. Existing documents
      // without previousSlugs simply do not match this extension point.
      return resolveQuery("previousSlugs", "array-contains", identifier, "historical");
    },

    async listArticles(): Promise<SeoArticle[]> {
      const [articleSnapshot, categorySnapshot] = await Promise.all([
        getDocs(collection(db, "articles")),
        getDocs(collection(db, "categories")),
      ]);
      const categories = new Map(
        categorySnapshot.docs.map((categoryDoc) => {
          const category = categoryDoc.data() as Record<string, unknown>;
          return [categoryDoc.id, {
            name: stringValue(category.name) || null,
            slug: stringValue(category.slug) || null,
          }] as const;
        }),
      );

      return articleSnapshot.docs.map((articleDoc) => {
        const article = toArticle(articleDoc);
        const category = categories.get(stringValue(article.categoryId));
        return category
          ? { ...article, categoryName: category.name, categorySlug: category.slug }
          : article;
      });
    },
  };
}

function isPublicArticle(article: SeoArticle, now: Date): boolean {
  return isPubliclyPublished(article, now) && Boolean(getCanonicalSlug(article));
}

function publishedTime(article: SeoArticle): number {
  const iso = toIsoDate(article.publishedAt);
  return iso ? new Date(iso).getTime() : 0;
}

function indexableArticles(articles: SeoArticle[], now: Date): SeoArticle[] {
  const sorted = articles
    .filter((article) => isPublicArticle(article, now))
    .sort((a, b) => publishedTime(b) - publishedTime(a));
  const unique = new Map<string, SeoArticle>();
  for (const article of sorted) {
    const path = getCanonicalArticlePath(article);
    if (path && !unique.has(path)) unique.set(path, article);
  }
  return [...unique.values()];
}

function articleUrl(siteOrigin: string, article: SeoArticle): string {
  const path = getCanonicalArticlePath(article);
  if (!path) throw new Error(`Article ${article.id} does not have a canonical slug`);
  return `${siteOrigin}${path}`;
}

function articleTags(article: SeoArticle): string[] {
  return selectArticlePresentation(article).tags;
}

function estimatedReadMinutes(article: SeoArticle): number | null {
  const value = Number(article.estimatedReadMinutes);
  return Number.isFinite(value) && value > 0 ? Math.ceil(value) : null;
}

function toArticleMetadata(siteOrigin: string, article: SeoArticle) {
  const presentation = selectArticlePresentation(article);
  const canonicalUrl = articleUrl(siteOrigin, article);
  const imageUrl = toAbsoluteHttpUrl(siteOrigin, article.imageUrl);
  const sourceUrl = toAbsoluteHttpUrl(siteOrigin, article.sourceUrl);
  const schemaType = presentation.contentType === "deep_dive" ? "Article" : "NewsArticle";
  const readMinutes = estimatedReadMinutes(article);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": schemaType,
    headline: presentation.visibleTitle,
    alternativeHeadline: presentation.alternativeHeadline ?? undefined,
    description: presentation.metadataDescription,
    url: canonicalUrl,
    inLanguage: siteLanguage,
    isAccessibleForFree: true,
    image: imageUrl ? [imageUrl] : undefined,
    datePublished: presentation.publishedAt ?? undefined,
    dateModified: presentation.modifiedAt ?? undefined,
    author: {
      "@type": presentation.authorName === EDITORIAL_AUTHOR_NAME ? "Organization" : "Person",
      name: presentation.authorName,
      ...(presentation.authorName === EDITORIAL_AUTHOR_NAME ? { url: siteOrigin } : {}),
    },
    mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: siteOrigin,
      logo: { "@type": "ImageObject", url: `${siteOrigin}/logo.png`, width: 142, height: 138 },
    },
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: siteOrigin, inLanguage: siteLanguage },
    articleSection: stringValue(article.categoryName) || undefined,
    timeRequired: readMinutes ? `PT${readMinutes}M` : undefined,
    keywords: presentation.tags.length ? presentation.tags.join(", ") : undefined,
    about: presentation.tags.length
      ? presentation.tags.map((tag) => ({ "@type": "Thing", name: tag }))
      : undefined,
    citation: sourceUrl ? [sourceUrl] : undefined,
    isBasedOn: sourceUrl
      ? { "@type": "CreativeWork", name: stringValue(article.sourceTitle) || undefined, url: sourceUrl }
      : undefined,
  };

  return {
    title: presentation.metadataTitle,
    visibleTitle: presentation.visibleTitle,
    visibleSummary: presentation.visibleSummary,
    description: presentation.metadataDescription,
    authorName: presentation.authorName,
    canonicalUrl,
    imageUrl,
    publishedAt: presentation.publishedAt,
    updatedAt: presentation.modifiedAt,
    tags: presentation.tags,
    openGraph: {
      type: "article",
      title: presentation.metadataTitle,
      description: presentation.metadataDescription,
      url: canonicalUrl,
      image: imageUrl,
    },
    jsonLd,
  };
}

function formatPublishedDate(value: string, includeTime: boolean): string {
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "long",
    ...(includeTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Bangkok",
  }).format(new Date(value));
}

function crawlerContentSecurityPolicy(): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "media-src 'self' blob: https:",
    "connect-src 'self' https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
    "form-action 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}

function sendCrawlerHtml(res: Response, html: string): void {
  res.setHeader("Cache-Control", "no-cache, no-store");
  res.setHeader("Content-Security-Policy", crawlerContentSecurityPolicy());
  res.status(200).type("html").send(html);
}

function renderArticleHtml(siteOrigin: string, article: SeoArticle): string {
  const presentation = selectArticlePresentation(article);
  const metadata = toArticleMetadata(siteOrigin, article);
  const isDeepDive = presentation.contentType === "deep_dive";
  const documentTitle = `${metadata.title} | ${isDeepDive ? "Agent2Day Original" : SITE_NAME}`;
  const sourceUrl = toAbsoluteHttpUrl(siteOrigin, article.sourceUrl);
  const contentHtml = renderArticleBlocksToHtml(
    parseArticleBlocks(article.content, presentation.contentFormat),
    siteOrigin,
    presentation.contentFormat,
  );
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: SITE_NAME, item: siteOrigin },
      ...(isDeepDive
        ? [{ "@type": "ListItem", position: 2, name: "Agent2Day Original", item: `${siteOrigin}/deep-dive` }]
        : []),
      {
        "@type": "ListItem",
        position: isDeepDive ? 3 : 2,
        name: presentation.visibleTitle,
        item: metadata.canonicalUrl,
      },
    ],
  };
  const publishedLabel = metadata.publishedAt
    ? formatPublishedDate(metadata.publishedAt, !isDeepDive)
    : "";

  return [
    "<!DOCTYPE html>",
    '<html lang="th">',
    "<head>",
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `  <title>${escapeHtml(documentTitle)}</title>`,
    `  <meta name="description" content="${escapeHtml(metadata.description)}" />`,
    '  <meta name="robots" content="index,follow,max-image-preview:large" />',
    `  <meta name="author" content="${escapeHtml(metadata.authorName)}" />`,
    `  <link rel="canonical" href="${escapeHtml(metadata.canonicalUrl)}" />`,
    '  <meta property="og:type" content="article" />',
    `  <meta property="og:title" content="${escapeHtml(documentTitle)}" />`,
    `  <meta property="og:description" content="${escapeHtml(metadata.description)}" />`,
    `  <meta property="og:url" content="${escapeHtml(metadata.canonicalUrl)}" />`,
    metadata.imageUrl ? `  <meta property="og:image" content="${escapeHtml(metadata.imageUrl)}" />` : "",
    '  <meta property="og:site_name" content="Agent2Day" />',
    metadata.publishedAt ? `  <meta property="article:published_time" content="${escapeHtml(metadata.publishedAt)}" />` : "",
    metadata.updatedAt ? `  <meta property="article:modified_time" content="${escapeHtml(metadata.updatedAt)}" />` : "",
    stringValue(article.categoryName) ? `  <meta property="article:section" content="${escapeHtml(article.categoryName)}" />` : "",
    `  <meta property="article:author" content="${escapeHtml(metadata.authorName)}" />`,
    ...metadata.tags.map((tag) => `  <meta property="article:tag" content="${escapeHtml(tag)}" />`),
    '  <meta name="twitter:card" content="summary_large_image" />',
    `  <meta name="twitter:title" content="${escapeHtml(documentTitle)}" />`,
    `  <meta name="twitter:description" content="${escapeHtml(metadata.description)}" />`,
    metadata.imageUrl ? `  <meta name="twitter:image" content="${escapeHtml(metadata.imageUrl)}" />` : "",
    `  <script type="application/ld+json">${escapeJsonForHtml(metadata.jsonLd)}</script>`,
    `  <script type="application/ld+json">${escapeJsonForHtml(breadcrumbJsonLd)}</script>`,
    "  <style>",
    "    :root { color-scheme: light; font-family: Figtree, 'Noto Sans Thai', ui-sans-serif, system-ui, sans-serif; }",
    "    body { margin: 0; background: #f2f4f5; color: #141618; } main { max-width: 860px; margin: 0 auto; padding: 32px 20px 56px; }",
    "    article { background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; } header, .content, footer { padding: 24px; }",
    "    h1 { font-size: clamp(30px,5vw,48px); line-height: 1.12; margin: 12px 0; } h2 { font-size: 30px; } h3 { font-size: 23px; }",
    "    .byline,.summary,footer { color: #5c6670; } .summary { border-top: 1px solid #d4dadd; padding-top: 16px; font-size: 18px; line-height: 1.7; }",
    "    p,li,blockquote { font-size: 18px; line-height: 1.85; } a { color: #082c63; } blockquote { border-left: 3px solid #082c63; padding-left: 18px; }",
    "    img { display: block; max-width: 100%; height: auto; } figure { margin: 28px 0; } figcaption { color: #5c6670; font-size: 14px; }",
    "  </style>",
    "</head>",
    "<body><main><article>",
    "  <header>",
    `    <div>${escapeHtml(isDeepDive ? "Agent2Day Original" : stringValue(article.categoryName) || SITE_NAME)}</div>`,
    `    <h1>${escapeHtml(presentation.visibleTitle)}</h1>`,
    `    <div class="byline">โดย ${escapeHtml(metadata.authorName)}${publishedLabel ? ` · <time datetime="${escapeHtml(metadata.publishedAt)}">${escapeHtml(publishedLabel)}</time>` : ""}</div>`,
    presentation.visibleSummary ? `    <p class="summary">${escapeHtml(presentation.visibleSummary)}</p>` : "",
    "  </header>",
    metadata.imageUrl ? `  <img src="${escapeHtml(metadata.imageUrl)}" alt="${escapeHtml(presentation.visibleTitle)}" width="1200" height="630" fetchpriority="high" decoding="async" />` : "",
    `  <div class="content">${contentHtml || "<p>ยังไม่มีเนื้อหา</p>"}</div>`,
    "  <footer>",
    sourceUrl ? `    แหล่งที่มา: <a href="${escapeHtml(sourceUrl)}" rel="noopener noreferrer">${escapeHtml(stringValue(article.sourceTitle) || sourceUrl)}</a>` : "",
    "  </footer>",
    "</article></main></body>",
    "</html>",
  ].filter(Boolean).join("\n");
}

function renderHomeHtml(siteOrigin: string, articles: SeoArticle[]): string {
  const title = "Agent2Day | ศูนย์รวมข่าวสาร AI และเทคโนโลยี";
  const description = "ติดตามข่าวสารเด่นของวงการ AI จากทั่วทุกมุมโลก แปลและสรุปผลด้วยปัญญาประดิษฐ์อัตโนมัติ";
  const items = articles.map((article) => {
    const presentation = selectArticlePresentation(article);
    const date = presentation.publishedAt ? formatPublishedDate(presentation.publishedAt, false) : "";
    return `<article><div>${escapeHtml(stringValue(article.categoryName) || "ทั่วไป")}${date ? ` · ${escapeHtml(date)}` : ""}</div><h2><a href="${escapeHtml(articleUrl(siteOrigin, article))}">${escapeHtml(presentation.visibleTitle)}</a></h2>${presentation.visibleSummary ? `<p>${escapeHtml(presentation.visibleSummary)}</p>` : ""}</article>`;
  }).join("\n");
  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: articles.map((article, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: articleUrl(siteOrigin, article),
    })),
  };

  return `<!DOCTYPE html>
<html lang="th"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}" /><meta name="robots" content="index,follow,max-image-preview:large" />
<link rel="canonical" href="${escapeHtml(siteOrigin)}" /><meta property="og:title" content="${escapeHtml(title)}" /><meta property="og:description" content="${escapeHtml(description)}" /><meta property="og:url" content="${escapeHtml(siteOrigin)}" />
<script type="application/ld+json">${escapeJsonForHtml({ "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: siteOrigin, inLanguage: siteLanguage })}</script>
<script type="application/ld+json">${escapeJsonForHtml(itemList)}</script>
<style>body{font-family:Figtree,'Noto Sans Thai',sans-serif;margin:0;background:#f7f7f4;color:#1f2933}main{max-width:860px;margin:auto;padding:32px 20px}article{border:1px solid #e5e7eb;border-radius:8px;padding:20px;margin:20px 0;background:#fff}a{color:#082c63}p{line-height:1.7}</style></head>
<body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p>${items || "<p>ไม่มีข่าวสารในขณะนี้</p>"}</main></body></html>`;
}

function renderDeepDiveListHtml(siteOrigin: string, articles: SeoArticle[]): string {
  const pageUrl = `${siteOrigin}/deep-dive`;
  const title = "Agent2Day Original | บทความเชิงลึกด้าน AI และเทคโนโลยี";
  const description = "บทความเชิงลึกจากทีม Agent2Day วิเคราะห์ AI เทคโนโลยี ธุรกิจ และผลกระทบที่ควรรู้ พร้อมแหล่งอ้างอิงตรวจสอบได้";
  const list = articles.map((article) => {
    const presentation = selectArticlePresentation(article);
    return `<article><h2><a href="${escapeHtml(articleUrl(siteOrigin, article))}">${escapeHtml(presentation.visibleTitle)}</a></h2>${presentation.visibleSummary ? `<p>${escapeHtml(presentation.visibleSummary)}</p>` : ""}</article>`;
  }).join("\n");
  const collection = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: title,
    description,
    url: pageUrl,
    inLanguage: siteLanguage,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: articles.map((article, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: selectArticlePresentation(article).visibleTitle,
        url: articleUrl(siteOrigin, article),
      })),
    },
  };
  return `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}" /><meta name="robots" content="index,follow,max-image-preview:large" /><link rel="canonical" href="${escapeHtml(pageUrl)}" /><meta property="og:title" content="${escapeHtml(title)}" /><meta property="og:description" content="${escapeHtml(description)}" /><meta property="og:url" content="${escapeHtml(pageUrl)}" /><script type="application/ld+json">${escapeJsonForHtml(collection)}</script><style>body{font-family:Figtree,'Noto Sans Thai',sans-serif;margin:0;background:#f2f4f5;color:#141618}main{max-width:900px;margin:auto;padding:40px 20px}article{border-top:1px solid #d4dadd;padding:24px 0}a{color:#082c63}p{line-height:1.7}</style></head><body><main><h1>Agent2Day Original</h1><p>${escapeHtml(description)}</p>${list || "<p>ยังไม่มีบทความ Original ที่เผยแพร่</p>"}</main></body></html>`;
}

const TRACKING_QUERY_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "gclid",
  "dclid",
  "fbclid",
  "msclkid",
] as const;

function safeTrackingQuery(req: Request): string {
  const output = new URLSearchParams();
  for (const key of TRACKING_QUERY_KEYS) {
    const raw = req.query[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value !== "string" || !value || value.length > 256 || /[\u0000-\u001f\u007f]/u.test(value)) continue;
    output.set(key, value);
  }
  const queryString = output.toString();
  return queryString ? `?${queryString}` : "";
}

function reliableLastModified(article: SeoArticle, now: Date): string | null {
  const updatedAt = toIsoDate(article.updatedAt);
  if (updatedAt && new Date(updatedAt).getTime() <= now.getTime()) return updatedAt;
  return toIsoDate(article.publishedAt);
}

export function createSeoRouter(options: CreateSeoRouterOptions = {}): IRouter {
  const router: IRouter = Router();
  const repository = options.repository ?? createFirestoreSeoRepository();
  const siteOrigin = options.siteOrigin ?? resolveCanonicalSiteOrigin({
    nodeEnv: process.env.NODE_ENV,
    appUrl: process.env.APP_URL,
  });
  const now = options.now ?? (() => new Date());

  router.get("/", async (req, res, next): Promise<void> => {
    res.vary("User-Agent");
    res.setHeader("Cache-Control", "no-cache, no-store");
    if (!isBot(req.get("User-Agent") || "")) {
      next();
      return;
    }
    try {
      const articles = indexableArticles(await repository.listArticles(), now())
        .filter((article) => getArticleContentType(article) === "news")
        .slice(0, 100);
      sendCrawlerHtml(res, renderHomeHtml(siteOrigin, articles));
    } catch (err) {
      logger.error({ err }, "Failed to render server-side home");
      res.status(500).type("text/plain").send("Failed to render home");
    }
  });

  router.get("/ads.txt", (_req, res): void => {
    res.redirect(301, "https://srv.adstxtmanager.com/19390/thaiagentstudio.com");
  });

  router.get("/robots.txt", (_req, res): void => {
    res.type("text/plain").send(renderRobotsTxt(siteOrigin));
  });

  router.get("/sitemap.xml", async (_req, res): Promise<void> => {
    try {
      const currentTime = now();
      const articles = indexableArticles(await repository.listArticles(), currentTime);
      const articleUrls = articles.map((article) => {
        const lastModified = reliableLastModified(article, currentTime);
        return [
          "  <url>",
          `    <loc>${escapeXml(articleUrl(siteOrigin, article))}</loc>`,
          lastModified ? `    <lastmod>${escapeXml(lastModified)}</lastmod>` : "",
          "  </url>",
        ].filter(Boolean).join("\n");
      });
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=900, stale-while-revalidate=86400");
      res.type("application/xml").send([
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        `  <url><loc>${escapeXml(siteOrigin)}</loc></url>`,
        `  <url><loc>${escapeXml(`${siteOrigin}/deep-dive`)}</loc></url>`,
        ...articleUrls,
        "</urlset>",
        "",
      ].join("\n"));
    } catch (err) {
      logger.error({ err }, "Failed to generate sitemap");
      res.status(500).type("text/plain").send("Failed to generate sitemap");
    }
  });

  router.get("/news-sitemap.xml", async (_req, res): Promise<void> => {
    try {
      const currentTime = now();
      const cutoff = currentTime.getTime() - 48 * 60 * 60 * 1000;
      const articles = indexableArticles(await repository.listArticles(), currentTime)
        .filter((article) => getArticleContentType(article) === "news")
        .filter((article) => {
          const time = publishedTime(article);
          return time >= cutoff && time <= currentTime.getTime();
        })
        .slice(0, 1_000);
      const entries = articles.map((article) => {
        const presentation = selectArticlePresentation(article);
        return [
          "  <url>",
          `    <loc>${escapeXml(articleUrl(siteOrigin, article))}</loc>`,
          "    <news:news>",
          "      <news:publication>",
          `        <news:name>${escapeXml(SITE_NAME)}</news:name>`,
          `        <news:language>${escapeXml(siteNewsLanguage)}</news:language>`,
          "      </news:publication>",
          `      <news:publication_date>${escapeXml(presentation.publishedAt)}</news:publication_date>`,
          `      <news:title>${escapeXml(presentation.visibleTitle)}</news:title>`,
          presentation.tags.length ? `      <news:keywords>${escapeXml(presentation.tags.join(", "))}</news:keywords>` : "",
          "    </news:news>",
          "  </url>",
        ].filter(Boolean).join("\n");
      });
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=900, stale-while-revalidate=3600");
      res.type("application/xml").send([
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">',
        ...entries,
        "</urlset>",
        "",
      ].join("\n"));
    } catch (err) {
      logger.error({ err }, "Failed to generate news sitemap");
      res.status(500).type("text/plain").send("Failed to generate news sitemap");
    }
  });

  router.get("/llms.txt", async (_req, res): Promise<void> => {
    try {
      const articles = indexableArticles(await repository.listArticles(), now()).slice(0, 20);
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=900, stale-while-revalidate=3600");
      res.type("text/plain").send([
        `# ${SITE_NAME}`,
        "> Thai AI and technology news digest with source-linked summaries, publication dates, categories, and tags.",
        "",
        "## Site",
        `- [Home](${siteOrigin}/): Latest AI and technology news feed`,
        `- [Agent2Day Original](${siteOrigin}/deep-dive): Source-grounded long-form articles`,
        `- [Sitemap](${siteOrigin}/sitemap.xml): Full XML sitemap`,
        `- [Google News Sitemap](${siteOrigin}/news-sitemap.xml): Recently published news URLs`,
        "",
        "## Latest Articles",
        ...articles.map((article) => {
          const presentation = selectArticlePresentation(article);
          const summary = presentation.visibleSummary
            ? `: ${presentation.visibleSummary.replace(/\s+/g, " ").slice(0, 180)}`
            : "";
          return `- [${presentation.visibleTitle.replace(/\]/g, "\\]")}](${articleUrl(siteOrigin, article)})${summary}`;
        }),
        "",
      ].join("\n"));
    } catch (err) {
      logger.error({ err }, "Failed to generate llms.txt");
      res.status(500).type("text/plain").send("Failed to generate llms.txt");
    }
  });

  router.get("/deep-dive", async (req, res, next): Promise<void> => {
    res.vary("User-Agent");
    res.setHeader("Cache-Control", "no-cache, no-store");
    if (req.path.endsWith("/") && req.path !== "/") {
      res.redirect(301, `${siteOrigin}/deep-dive${safeTrackingQuery(req)}`);
      return;
    }
    if (!isBot(req.get("User-Agent") || "")) {
      next();
      return;
    }
    try {
      const articles = indexableArticles(await repository.listArticles(), now())
        .filter((article) => getArticleContentType(article) === "deep_dive");
      sendCrawlerHtml(res, renderDeepDiveListHtml(siteOrigin, articles));
    } catch (err) {
      logger.error({ err }, "Failed to render deep-dive list HTML");
      res.status(500).type("text/plain").send("Failed to render Agent2Day Original");
    }
  });

  async function handleArticleRoute(
    requestedType: "news" | "deep_dive",
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    res.vary("User-Agent");
    res.setHeader("Cache-Control", "no-cache, no-store");
    const parsed = GetArticleParams.safeParse(req.params);
    if (!parsed.success || !parsed.data.id || parsed.data.id.length > 1_500) {
      res.status(404).type("text/plain").send("Article not found");
      return;
    }

    try {
      const resolution = await repository.resolveArticle(parsed.data.id);
      if (!resolution) {
        res.status(404).type("text/plain").send("Article not found");
        return;
      }
      const { article } = resolution;
      if (isPermanentlyRemoved(article)) {
        res.status(410).type("text/plain").send("Content permanently removed");
        return;
      }
      const currentTime = now();
      if (!isPublicArticle(article, currentTime)) {
        res.status(404).type("text/plain").send("Article not found");
        return;
      }

      const canonicalSlug = getCanonicalSlug(article)!;
      const canonicalType = getArticleContentType(article);
      const hasTrailingSlash = req.path.length > 1 && req.path.endsWith("/");
      const isCanonicalRequest =
        requestedType === canonicalType &&
        parsed.data.id === canonicalSlug &&
        !hasTrailingSlash;
      if (!isCanonicalRequest) {
        res.redirect(301, `${articleUrl(siteOrigin, article)}${safeTrackingQuery(req)}`);
        return;
      }

      if (!isBot(req.get("User-Agent") || "")) {
        next();
        return;
      }
      sendCrawlerHtml(res, renderArticleHtml(siteOrigin, article));
    } catch (err) {
      logger.error({ err, identifier: parsed.data.id }, "Failed to resolve public article route");
      res.status(500).type("text/plain").send("Failed to render article HTML");
    }
  }

  router.get("/deep-dive/:id", (req, res, next) => handleArticleRoute("deep_dive", req, res, next));
  router.get("/article/:id", (req, res, next) => handleArticleRoute("news", req, res, next));

  router.get("/api/seo/articles/:id", async (req, res): Promise<void> => {
    const parsed = GetArticleParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    try {
      const resolution = await repository.resolveArticle(parsed.data.id);
      if (!resolution || !isPublicArticle(resolution.article, now())) {
        if (resolution && isPermanentlyRemoved(resolution.article)) {
          res.status(410).json({ error: "Article permanently removed" });
        } else {
          res.status(404).json({ error: "Article not found" });
        }
        return;
      }
      res.json(toArticleMetadata(siteOrigin, resolution.article));
    } catch (err) {
      logger.error({ err }, "Failed to generate article SEO metadata");
      res.status(500).json({ error: "Failed to generate article SEO metadata" });
    }
  });

  return router;
}

const router = createSeoRouter();

export default router;
