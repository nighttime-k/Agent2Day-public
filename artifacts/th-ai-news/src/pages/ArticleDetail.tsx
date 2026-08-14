import { useEffect, useState } from "react";
import { useLocation, useParams, Link } from "wouter";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { ArrowLeft, Calendar, ExternalLink, Eye, Share2, Tag, Sun, Moon, User } from "lucide-react";
import { Helmet } from "react-helmet-async";
import { useGetArticle, useListArticles, getGetArticleQueryKey } from "@workspace/api-client-react";
import {
  CANONICAL_PRODUCTION_ORIGIN,
  EDITORIAL_AUTHOR_NAME,
  getCanonicalArticlePath,
  selectArticlePresentation,
  toAbsoluteHttpUrl,
} from "@workspace/article-presentation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AudioPlayer } from "@/components/article/AudioPlayer";
import { AdSlotView } from "@/components/ad/AdSlotView";
import { AffiliateWidget } from "@/components/affiliate/AffiliateWidget";
import { ArticleCard } from "@/components/article/ArticleCard";
import { MarkdownArticle } from "@/components/article/MarkdownArticle";
import { useTheme } from "next-themes";

function getSafeCanonicalArticlePath(
  article: Parameters<typeof getCanonicalArticlePath>[0],
): string | null {
  try {
    return getCanonicalArticlePath(article);
  } catch {
    return null;
  }
}

export default function ArticleDetail() {
  const { id } = useParams<{ id: string }>();
  const articleId = id ?? "";
  const [, setLocation] = useLocation();

  const [mounted, setMounted] = useState(false);
  const [copied, setCopied] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
  }, []);

  const { data: article, isLoading, error } = useGetArticle(articleId, {
    query: {
      enabled: !!articleId,
      queryKey: getGetArticleQueryKey(articleId),
    },
  });

  useEffect(() => {
    if (article?.contentType !== "deep_dive") return;
    const canonicalPath = getSafeCanonicalArticlePath(article);
    if (canonicalPath) setLocation(canonicalPath, { replace: true });
  }, [article?.contentType, article?.slug, article?.id, setLocation]);

  useEffect(() => {
    if (!articleId || !article?.title) return;

    const startTime = Date.now();

    return () => {
      const durationSeconds = Math.round((Date.now() - startTime) / 1000);

      if (durationSeconds >= 3) {
        fetch("/api/analytics/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            articleId: String(articleId),
            articleTitle: article.title,
            duration: durationSeconds,
          }),
        }).catch((readError) => console.warn("Failed to log view duration", readError));
      }
    };
  }, [articleId, article?.title]);

  const { data: relatedArticles } = useListArticles(
    {
      categoryId: article?.categoryId,
      limit: 3,
      status: "published",
      contentType: "news",
    },
    {
      query: {
        enabled: !!article?.categoryId,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        queryKey: ["related", article?.categoryId] as any,
      },
    }
  );

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <Helmet>
          <title>กำลังโหลดบทความ... | Agent2Day</title>
        </Helmet>
        <Skeleton className="mb-8 h-10 w-32" />
        <Skeleton className="mb-4 h-12 w-full" />
        <Skeleton className="mb-8 h-12 w-3/4" />
        <Skeleton className="mb-8 h-[360px] w-full rounded-xl" />
        <div className="space-y-4">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      </div>
    );
  }

  const canonicalArticlePath = article ? getSafeCanonicalArticlePath(article) : null;

  if (error || !article || !canonicalArticlePath) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center">
        <Helmet>
          <meta name="robots" content="noindex,follow" />
          <title>ไม่พบบทความ | Agent2Day</title>
        </Helmet>
        <h1 className="text-3xl font-bold tracking-tight">ไม่พบบทความ</h1>
        <p className="thai-reading mt-3 text-sm text-muted-foreground">บทความนี้อาจถูกลบ หรือยังไม่พร้อมเผยแพร่</p>
        <Link href="/">
          <Button className="mt-6 rounded-lg">กลับสู่หน้าแรก</Button>
        </Link>
      </div>
    );
  }

  if (article.contentType === "deep_dive") {
    return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">กำลังเปิดหน้า Agent2Day Original…</div>;
  }

  const presentation = selectArticlePresentation(article);
  const siteOrigin = CANONICAL_PRODUCTION_ORIGIN;
  const articleUrl = `${siteOrigin}${canonicalArticlePath}`;
  const articleHeroImage = toAbsoluteHttpUrl(siteOrigin, article.imageUrl);
  const sourceUrl = toAbsoluteHttpUrl(siteOrigin, article.sourceUrl);
  const sourceTitle = typeof article.sourceTitle === "string" ? article.sourceTitle.trim() : "";
  const articleContent = typeof article.content === "string" ? article.content : "";
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: presentation.visibleTitle,
    alternativeHeadline: presentation.alternativeHeadline ?? undefined,
    description: presentation.metadataDescription,
    url: articleUrl,
    inLanguage: "th-TH",
    isAccessibleForFree: true,
    image: articleHeroImage ? [articleHeroImage] : undefined,
    datePublished: presentation.publishedAt ?? undefined,
    dateModified: presentation.modifiedAt ?? undefined,
    author: {
      "@type": presentation.authorName === EDITORIAL_AUTHOR_NAME ? "Organization" : "Person",
      name: presentation.authorName,
      ...(presentation.authorName === EDITORIAL_AUTHOR_NAME ? { url: siteOrigin } : {}),
    },
    publisher: {
      "@type": "Organization",
      name: "Agent2Day",
      url: siteOrigin,
      logo: {
        "@type": "ImageObject",
        url: `${siteOrigin}/logo.png`,
      },
    },
    mainEntityOfPage: { "@type": "WebPage", "@id": articleUrl },
    articleSection: article.categoryName,
    keywords: presentation.tags.join(", "),
    about: presentation.tags.map((tag) => ({ "@type": "Thing", name: tag })),
    citation: sourceUrl ? [sourceUrl] : undefined,
    isBasedOn: sourceUrl
      ? {
          "@type": "CreativeWork",
          name: sourceTitle || undefined,
          url: sourceUrl,
        }
      : undefined,
  };

  async function copyArticleLink() {
    try {
      await navigator.clipboard.writeText(articleUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-accent pb-16">
      <Helmet>
        <title>{presentation.metadataTitle} | Agent2Day</title>
        <meta name="description" content={presentation.metadataDescription} />
        <meta name="robots" content="index,follow,max-image-preview:large" />
        <meta name="author" content={presentation.authorName} />
        <link rel="canonical" href={articleUrl} />
        <meta property="og:type" content="article" />
        <meta property="og:title" content={`${presentation.metadataTitle} | Agent2Day`} />
        <meta property="og:description" content={presentation.metadataDescription} />
        <meta property="og:url" content={articleUrl} />
        {articleHeroImage ? <meta property="og:image" content={articleHeroImage} /> : null}
        <meta property="og:site_name" content="Agent2Day" />
        {presentation.publishedAt ? <meta property="article:published_time" content={presentation.publishedAt} /> : null}
        {presentation.modifiedAt ? <meta property="article:modified_time" content={presentation.modifiedAt} /> : null}
        {article.categoryName && <meta property="article:section" content={article.categoryName} />}
        <meta property="article:author" content={presentation.authorName} />
        {presentation.tags.map((tag) => <meta key={tag} property="article:tag" content={tag} />)}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`${presentation.metadataTitle} | Agent2Day`} />
        <meta name="twitter:description" content={presentation.metadataDescription} />
        {articleHeroImage ? <meta name="twitter:image" content={articleHeroImage} /> : null}
        <script type="application/ld+json">{JSON.stringify(articleJsonLd)}</script>
      </Helmet>
      <header className="sticky top-0 z-40 border-b border-border bg-card/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex min-w-0 items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <img src="/logo.png" width={44} height={44} alt="" aria-hidden="true" className="h-11 w-11 shrink-0 rounded-xl object-contain" />
            <div className="min-w-0">
              <span className="block truncate text-sm font-bold tracking-wide">Agent2Day</span>
              <span className="block truncate text-xs text-muted-foreground">อัปเดต AI ทุกวัน แบบเข้าใจง่าย</span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="h-11 w-11 rounded-lg text-foreground hover:bg-muted"
              aria-label={resolvedTheme === "dark" ? "เปลี่ยนเป็นธีมสว่าง" : "เปลี่ยนเป็นธีมมืด"}
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="h-5 w-5 text-amber-500 transition-colors" />
              ) : (
                <Moon className="h-5 w-5 text-foreground transition-colors" />
              )}
            </Button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-5xl px-4 py-6 sm:py-8 lg:py-10">
        <aside
          className="absolute inset-y-0 left-full ml-4 hidden w-40 min-[1280px]:block"
          aria-label="โฆษณาด้านขวาของบทความ"
        >
          <div className="sticky top-24">
            <AdSlotView placement="article_side" />
          </div>
        </aside>

        <Link
          href="/"
          className="mb-8 inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeft className="h-4 w-4" />
          กลับไปหน้า feed
        </Link>

        <article>
          <header className="mx-auto max-w-3xl pb-8 pt-2 md:pb-10 md:pt-4">
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
              {article.categoryName && (
                <Badge className="bg-primary/10 text-primary hover:bg-primary/10">{article.categoryName}</Badge>
              )}
              {presentation.publishedAt ? (
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  <time dateTime={presentation.publishedAt}>
                    {format(new Date(presentation.publishedAt), "d MMMM yyyy HH:mm", { locale: th })}
                  </time>
                </span>
              ) : (
                <span>รอเผยแพร่</span>
              )}
              <span className="flex items-center gap-1.5">
                <User className="h-4 w-4" aria-hidden="true" />
                {presentation.authorName}
              </span>
              <span className="flex items-center gap-1.5">
                <Eye className="h-4 w-4" aria-hidden="true" />
                {(article.viewCount || 0).toLocaleString()} ครั้ง
              </span>
            </div>

            <h1 className="break-words text-balance text-3xl font-extrabold leading-[1.22] tracking-[-0.03em] sm:text-4xl md:text-5xl">
              {presentation.visibleTitle}
            </h1>

            {presentation.visibleSummary ? (
              <p className="thai-reading mt-6 border-t border-border pt-5 text-base font-medium text-muted-foreground md:text-lg">
                {presentation.visibleSummary}
              </p>
            ) : null}
          </header>

          {articleHeroImage && (
            <figure className="m-0 overflow-hidden rounded-xl bg-muted">
              <img
                src={articleHeroImage}
                alt={presentation.visibleTitle}
                width={1200}
                height={630}
                fetchPriority="high"
                decoding="async"
                className="aspect-[16/9] max-h-[580px] w-full object-cover"
              />
              <figcaption className="bg-background px-2 py-3 text-left text-xs text-muted-foreground">
                ภาพประกอบบทความ
              </figcaption>
            </figure>
          )}

          <div className="mx-auto max-w-3xl pt-8 md:pt-10">
            {article.audioUrl && <AudioPlayer src={article.audioUrl} title="ฟังเสียงอ่านบทความ" />}

            {article.tags && article.tags.length > 0 && (
              <div className="mb-8 flex flex-wrap items-center gap-2 border-b pb-6">
                <span className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <Tag className="h-4 w-4" />
                  แท็ก
                </span>
                {article.tags.map((tag) => (
                  <Link key={tag.slug} href={`/?tag=${encodeURIComponent(tag.slug)}`}>
                    <Badge variant="outline" className="inline-flex min-h-11 cursor-pointer items-center rounded-md hover:border-primary/35 hover:text-primary">
                      {tag.name}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}

            <div className="thai-reading prose prose-lg max-w-none text-pretty text-foreground prose-headings:text-balance prose-headings:font-bold prose-a:text-primary">
              {articleContent.trim() ? (
                <MarkdownArticle
                  content={articleContent}
                  format={presentation.contentFormat}
                  renderAfterBlock={(index, total) => {
                    const adIndex = total >= 6 ? 2 : total >= 3 ? 1 : -1;
                    return index === adIndex ? <AdSlotView placement="in_article" className="not-prose my-8 md:my-10" /> : null;
                  }}
                />
              ) : (
                <p className="text-muted-foreground italic">ยังไม่มีเนื้อหา</p>
              )}
            </div>

            {sourceUrl && (
              <div className="mt-12 flex items-start gap-3 border-y py-5 text-sm">
                <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <div className="font-semibold">แหล่งที่มา</div>
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 block break-all text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {sourceTitle || sourceUrl}
                  </a>
                </div>
              </div>
            )}

            <div className="mt-10 flex flex-col gap-3 border-y py-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 font-semibold">
                <Tag className="h-5 w-5 text-muted-foreground" />
                แชร์บทความนี้
              </div>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 gap-2 rounded-lg"
                onClick={copyArticleLink}
                aria-live="polite"
              >
                <Share2 className="h-4 w-4" />
                {copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}
              </Button>
            </div>
          </div>
        </article>

        <div className="mt-8">
          <AffiliateWidget article={article} />
        </div>

        {relatedArticles?.articles && relatedArticles.articles.length > 1 && (
          <section className="mt-12 border-t pt-8">
            <h2 className="text-2xl font-bold tracking-tight">บทความที่เกี่ยวข้อง</h2>
            <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
              {relatedArticles.articles
                .filter(
                  (related: any) =>
                    related.id !== article.id && related.slug !== article.slug && related.slug !== articleId,
                )
                .slice(0, 3)
                .map((related: any) => (
                  <ArticleCard key={related.id} article={related} />
                ))}
            </div>
          </section>
        )}
      </main>

      <AdSlotView placement="footer" />
    </div>
  );
}
