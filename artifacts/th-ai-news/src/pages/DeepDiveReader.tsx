import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { ArrowLeft, BookOpen, Calendar, Clock, ExternalLink, Moon, Share2, Sun, Tag, User } from "lucide-react";
import { Helmet } from "react-helmet-async";
import { useTheme } from "next-themes";
import { getGetArticleQueryKey, useGetArticle, useListArticles } from "@workspace/api-client-react";
import {
  CANONICAL_PRODUCTION_ORIGIN,
  EDITORIAL_AUTHOR_NAME,
  getCanonicalArticlePath,
  selectArticlePresentation,
  toAbsoluteHttpUrl,
} from "@workspace/article-presentation";
import { AdSlotView } from "@/components/ad/AdSlotView";
import { AudioPlayer } from "@/components/article/AudioPlayer";
import { MarkdownArticle } from "@/components/article/MarkdownArticle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

function getSafeCanonicalArticlePath(
  article: Parameters<typeof getCanonicalArticlePath>[0],
): string | null {
  try {
    return getCanonicalArticlePath(article);
  } catch {
    return null;
  }
}

export default function DeepDiveReader() {
  const { slug } = useParams<{ slug: string }>();
  const articleKey = slug ?? "";
  const [mounted, setMounted] = useState(false);
  const [copied, setCopied] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const { data: article, isLoading, error } = useGetArticle(articleKey, {
    query: { enabled: !!articleKey, queryKey: getGetArticleQueryKey(articleKey) },
  });
  const { data: relatedData } = useListArticles(
    { contentType: "deep_dive", status: "published", limit: 4, page: 1 },
    { query: { enabled: Boolean(article?.id) } },
  );

  useEffect(() => setMounted(true), []);
  useEffect(() => window.scrollTo({ top: 0 }), [articleKey]);
  useEffect(() => {
    if (!articleKey || !article?.title || article.contentType !== "deep_dive") return;
    const startedAt = Date.now();
    return () => {
      const duration = Math.round((Date.now() - startedAt) / 1000);
      if (duration < 3) return;
      fetch("/api/analytics/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId: article.id, articleTitle: article.title, duration }),
      }).catch(() => undefined);
    };
  }, [article?.id, article?.title, article?.contentType, articleKey]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8" aria-busy="true">
        <Helmet><title>กำลังโหลด Agent2Day Original...</title></Helmet>
        <Skeleton className="mb-8 h-11 w-44" />
        <div className="mx-auto max-w-3xl"><Skeleton className="h-12 w-full" /><Skeleton className="mt-4 h-12 w-3/4" /></div>
        <Skeleton className="mt-10 aspect-[16/9] w-full rounded-xl" />
      </div>
    );
  }

  const canonicalArticlePath = article ? getSafeCanonicalArticlePath(article) : null;

  if (error || !article || article.contentType !== "deep_dive" || !canonicalArticlePath) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center">
        <Helmet><title>ไม่พบบทความ | Agent2Day Original</title><meta name="robots" content="noindex,follow" /></Helmet>
        <h1 className="text-3xl font-bold tracking-tight">ไม่พบบทความ</h1>
        <p className="thai-reading mt-3 text-sm text-muted-foreground">บทความนี้อาจยังไม่ได้เผยแพร่ หรือ URL ไม่ถูกต้อง</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/deep-dive"><Button variant="outline" className="min-h-11">ดู Original ทั้งหมด</Button></Link><Link href="/"><Button className="min-h-11">กลับสู่หน้าแรก</Button></Link></div>
      </div>
    );
  }

  const presentation = selectArticlePresentation(article);
  const siteUrl = CANONICAL_PRODUCTION_ORIGIN;
  const articleUrl = `${siteUrl}${canonicalArticlePath}`;
  const articleHeroImage = toAbsoluteHttpUrl(siteUrl, article.imageUrl);
  const sourceUrl = toAbsoluteHttpUrl(siteUrl, article.sourceUrl);
  const sourceTitle = typeof article.sourceTitle === "string" ? article.sourceTitle.trim() : "";
  const tags = article.tags ?? [];
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: presentation.visibleTitle,
    alternativeHeadline: presentation.alternativeHeadline ?? undefined,
    description: presentation.metadataDescription,
    url: articleUrl,
    inLanguage: "th-TH",
    isAccessibleForFree: true,
    image: articleHeroImage
      ? [{ "@type": "ImageObject", url: articleHeroImage, width: 1200, height: 630 }]
      : undefined,
    datePublished: presentation.publishedAt ?? undefined,
    dateModified: presentation.modifiedAt ?? undefined,
    author: {
      "@type": presentation.authorName === EDITORIAL_AUTHOR_NAME ? "Organization" : "Person",
      name: presentation.authorName,
      ...(presentation.authorName === EDITORIAL_AUTHOR_NAME ? { url: siteUrl } : {}),
    },
    publisher: { "@type": "Organization", name: "Agent2Day", url: siteUrl, logo: { "@type": "ImageObject", url: `${siteUrl}/logo.png` } },
    mainEntityOfPage: { "@type": "WebPage", "@id": articleUrl },
    articleSection: article.categoryName || "Agent2Day Original",
    timeRequired: `PT${article.estimatedReadMinutes || 1}M`,
    keywords: presentation.tags.join(", "),
    about: presentation.tags.map((tag) => ({ "@type": "Thing", name: tag })),
    citation: sourceUrl ? [sourceUrl] : undefined,
    isBasedOn: sourceUrl ? { "@type": "CreativeWork", name: sourceTitle || undefined, url: sourceUrl } : undefined,
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Agent2Day", item: siteUrl },
      { "@type": "ListItem", position: 2, name: "Agent2Day Original", item: `${siteUrl}/deep-dive` },
      { "@type": "ListItem", position: 3, name: presentation.visibleTitle, item: articleUrl },
    ],
  };
  const relatedArticles = ((relatedData as any)?.articles ?? [])
    .filter((item: any) => item.id !== article.id && item.contentType === "deep_dive")
    .filter((item: any) => Boolean(getSafeCanonicalArticlePath(item)))
    .slice(0, 3);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(articleUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="min-h-screen bg-background pb-16 text-foreground selection:bg-accent">
      <Helmet>
        <title>{presentation.metadataTitle} | Agent2Day Original</title>
        <meta name="description" content={presentation.metadataDescription} />
        <meta name="robots" content="index,follow,max-image-preview:large" />
        <meta name="author" content={presentation.authorName} />
        <link rel="canonical" href={articleUrl} />
        <meta property="og:type" content="article" />
        <meta property="og:title" content={`${presentation.metadataTitle} | Agent2Day Original`} />
        <meta property="og:description" content={presentation.metadataDescription} />
        <meta property="og:url" content={articleUrl} />
        {articleHeroImage ? <meta property="og:image" content={articleHeroImage} /> : null}
        <meta property="og:site_name" content="Agent2Day" />
        {presentation.publishedAt ? <meta property="article:published_time" content={presentation.publishedAt} /> : null}
        {presentation.modifiedAt ? <meta property="article:modified_time" content={presentation.modifiedAt} /> : null}
        <meta property="article:section" content={article.categoryName || "Agent2Day Original"} />
        {presentation.tags.map((tag) => <meta key={tag} property="article:tag" content={tag} />)}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`${presentation.metadataTitle} | Agent2Day Original`} />
        <meta name="twitter:description" content={presentation.metadataDescription} />
        {articleHeroImage ? <meta name="twitter:image" content={articleHeroImage} /> : null}
        <script type="application/ld+json">{JSON.stringify(articleJsonLd)}</script>
        <script type="application/ld+json">{JSON.stringify(breadcrumbJsonLd)}</script>
      </Helmet>

      <header className="sticky top-0 z-40 border-b border-border bg-card/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex min-w-0 items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <img src="/logo.png" width={44} height={44} alt="" aria-hidden="true" className="h-11 w-11 shrink-0 rounded-xl object-contain" />
            <div className="min-w-0"><span className="block truncate text-sm font-bold tracking-wide">Agent2Day</span><span className="block truncate text-xs text-muted-foreground">อัปเดต AI ทุกวัน แบบเข้าใจง่าย</span></div>
          </Link>
          <Button variant="ghost" size="icon" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} className="h-11 w-11 rounded-lg" aria-label={resolvedTheme === "dark" ? "เปลี่ยนเป็นธีมสว่าง" : "เปลี่ยนเป็นธีมมืด"}>
            {mounted && resolvedTheme === "dark" ? <Sun className="h-5 w-5 text-amber-500" /> : <Moon className="h-5 w-5" />}
          </Button>
        </div>
      </header>

      <main className="relative mx-auto max-w-5xl px-4 py-6 sm:py-8 lg:py-10">
        <aside className="absolute inset-y-0 left-full ml-4 hidden w-40 min-[1280px]:block" aria-label="โฆษณาด้านขวาของบทความ"><div className="sticky top-24"><AdSlotView placement="article_side" /></div></aside>
        <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Link href="/deep-dive" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 font-semibold transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><ArrowLeft className="h-4 w-4" /> Agent2Day Original</Link>
          <span aria-hidden="true">/</span><span className="max-w-full truncate">{presentation.visibleTitle}</span>
        </nav>

        <article>
          <header className="mx-auto max-w-3xl pb-8 pt-2 md:pb-10 md:pt-4">
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
              <Badge className="gap-1.5 border-primary/15 bg-accent text-primary hover:bg-accent"><BookOpen className="h-3 w-3" /> Agent2Day Original</Badge>
              {presentation.publishedAt ? <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" /><time dateTime={presentation.publishedAt}>{format(new Date(presentation.publishedAt), "d MMMM yyyy", { locale: th })}</time></span> : null}
              <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" /> อ่าน {article.estimatedReadMinutes || 1} นาที</span>
              <span className="flex items-center gap-1.5"><User className="h-4 w-4" /> {presentation.authorName}</span>
            </div>
            <h1 className="break-words text-balance text-3xl font-extrabold leading-[1.22] tracking-[-0.03em] sm:text-4xl md:text-5xl">{presentation.visibleTitle}</h1>
            {presentation.visibleSummary ? <p className="thai-reading mt-6 border-t border-border pt-5 text-base font-medium text-muted-foreground md:text-lg">{presentation.visibleSummary}</p> : null}
          </header>

          {articleHeroImage ? <figure className="m-0 overflow-hidden rounded-xl bg-muted"><img src={articleHeroImage} alt={presentation.visibleTitle} width={1200} height={630} fetchPriority="high" decoding="async" className="aspect-[16/9] max-h-[580px] w-full object-cover" /><figcaption className="bg-background px-2 py-3 text-xs text-muted-foreground">ภาพประกอบบทความ</figcaption></figure> : null}

          <div className="mx-auto max-w-3xl pt-8 md:pt-10">
            {article.audioUrl ? <AudioPlayer src={article.audioUrl} title="ฟังเสียงอ่านบทความ" /> : null}
            {tags.length ? <div className="mb-8 flex flex-wrap items-center gap-2 border-b pb-6"><span className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"><Tag className="h-4 w-4" /> แท็ก</span>{tags.map((tag) => <Link key={tag.slug} href={`/?tag=${encodeURIComponent(tag.slug)}`}><Badge variant="outline" className="inline-flex min-h-11 cursor-pointer items-center rounded-md hover:border-primary/35 hover:text-primary">{tag.name}</Badge></Link>)}</div> : null}
            <div className="thai-reading prose prose-lg max-w-none text-pretty text-foreground prose-headings:text-balance prose-headings:font-bold prose-a:text-primary prose-blockquote:border-primary prose-blockquote:text-muted-foreground">
              <MarkdownArticle
                content={article.content}
                format={presentation.contentFormat}
                renderAfterBlock={(index, total) => {
                  const adIndex = total >= 8 ? 3 : total >= 5 ? 2 : -1;
                  return index === adIndex ? <AdSlotView placement="in_article" className="not-prose my-8 md:my-10" /> : null;
                }}
              />
            </div>

            {sourceUrl ? <div className="mt-12 flex items-start gap-3 border-y py-5 text-sm"><ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /><div className="min-w-0"><div className="font-semibold">แหล่งที่มา</div><a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{sourceTitle || sourceUrl}</a></div></div> : null}
            <div className="mt-10 flex flex-col gap-3 border-y py-5 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-2 font-semibold"><Share2 className="h-5 w-5 text-muted-foreground" /> แชร์บทความนี้</div><Button variant="outline" size="sm" className="min-h-11 gap-2 rounded-lg" onClick={copyLink} aria-live="polite"><Share2 className="h-4 w-4" />{copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}</Button></div>
          </div>
        </article>

        {relatedArticles.length ? <section className="mt-12 border-t pt-8"><h2 className="text-2xl font-bold tracking-tight">Agent2Day Original อื่นๆ</h2><div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">{relatedArticles.map((item: any) => <Link key={item.id} href={getSafeCanonicalArticlePath(item)!} className="group overflow-hidden rounded-xl border bg-card transition-colors hover:border-primary/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><div className="aspect-[16/9] overflow-hidden bg-muted"><img src={item.imageUrl || "/logo.png"} alt={item.imageUrl ? item.title : ""} width={640} height={360} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" /></div><div className="p-4"><div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground"><Badge variant="secondary">Original</Badge><span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {item.estimatedReadMinutes || 1} นาที</span></div><h3 className="text-base font-bold leading-snug tracking-tight transition-colors group-hover:text-primary line-clamp-2">{item.title}</h3><p className="thai-reading mt-2 text-sm text-muted-foreground line-clamp-2">{item.summary}</p></div></Link>)}</div></section> : null}
      </main>

      <AdSlotView placement="footer" />
    </div>
  );
}
