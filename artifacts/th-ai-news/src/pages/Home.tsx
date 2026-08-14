import { useState, useEffect, useMemo, useId } from "react";
import { Link } from "wouter";
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Eye,
  RefreshCw,
  Rss,
  Search,
  SearchX,
  Sun,
  Moon,
  Tag,
  X,
} from "lucide-react";
import { Helmet } from "react-helmet-async";
import { useTheme } from "next-themes";
import { format, formatDistanceToNow } from "date-fns";
import { th } from "date-fns/locale";
import { useListArticles, useListCategories } from "@workspace/api-client-react";
import {
  CANONICAL_PRODUCTION_ORIGIN,
  getCanonicalArticlePath,
  toIsoDate,
} from "@workspace/article-presentation";
import { ArticleCard } from "@/components/article/ArticleCard";
import { AdSlotView } from "@/components/ad/AdSlotView";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

// Editorial reader pathways — Thai-first labels, English preserved as secondary.
const READER_PATHWAYS: Array<{
  id: string;
  labelTh: string;
  labelEn: string;
  apply: { tag?: string; categoryId?: string };
}> = [
  { id: "ai-regulation", labelTh: "กฎระเบียบ AI", labelEn: "AI Regulation", apply: { tag: "regulation" } },
  { id: "ai-tools", labelTh: "เครื่องมือ AI", labelEn: "AI Tools", apply: { tag: "ai-tools" } },
  { id: "security", labelTh: "ความปลอดภัยและความเป็นส่วนตัว", labelEn: "Security & Privacy", apply: { tag: "security" } },
  { id: "robotics", labelTh: "หุ่นยนต์", labelEn: "Robotics", apply: { tag: "robotics" } },
  { id: "enterprise-ai", labelTh: "AI สำหรับองค์กร", labelEn: "Enterprise AI", apply: { categoryId: "enterprise" } },
];

function getSafeCanonicalArticlePath(
  article: Parameters<typeof getCanonicalArticlePath>[0],
): string | null {
  try {
    return getCanonicalArticlePath(article);
  } catch {
    return null;
  }
}

function getSafeIsoDate(value: unknown): string | null {
  try {
    return toIsoDate(value);
  } catch {
    return null;
  }
}

export default function Home() {
  const [searchTerm, setSearchTerm] = useState(
    () => new URLSearchParams(window.location.search).get("search") ?? ""
  );
  const [activeCategory, setActiveCategory] = useState<string | null>(
    () => new URLSearchParams(window.location.search).get("category")
  );
  const [activeTag, setActiveTag] = useState<string | null>(
    () => new URLSearchParams(window.location.search).get("tag")
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const { resolvedTheme, setTheme } = useTheme();

  // Accessible IDs for aria-controls relationships
  const exploreId = useId();
  const searchId = useId();
  const editorialStandardsId = useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeCategory, activeTag, searchTerm]);

  // Sync active filters + search to URL so back/share works
  useEffect(() => {
    const params = new URLSearchParams();
    if (activeCategory) params.set("category", activeCategory);
    if (activeTag) params.set("tag", activeTag);
    if (searchTerm) params.set("search", searchTerm);
    const query = params.toString();
    const newUrl = query
      ? `${window.location.pathname}?${query}`
      : window.location.pathname;
    window.history.replaceState(null, "", newUrl);
  }, [activeCategory, activeTag, searchTerm]);

  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const clearFilters = () => {
    setActiveCategory(null);
    setActiveTag(null);
    setSearchTerm("");
  };

  const {
    data: articlesData,
    isLoading,
    isError: isArticlesError,
    refetch: refetchArticles,
  } = useListArticles({
    status: "published",
    contentType: "news",
    categoryId: activeCategory,
    search: searchTerm || undefined,
    tag: activeTag || undefined,
    limit: 50,
    page: currentPage,
  });

  const { data: deepDiveData } = useListArticles({
    status: "published",
    contentType: "deep_dive",
    limit: 2,
    page: 1,
  });

  const {
    data: categoriesData,
    isError: isCategoriesError,
    refetch: refetchCategories,
  } = useListCategories();

  const rawArticlesList = Array.isArray(articlesData)
    ? articlesData
    : (articlesData as any)?.articles || [];
  const rawDeepDiveArticles = Array.isArray(deepDiveData)
    ? deepDiveData
    : (deepDiveData as any)?.articles || [];
  const articlesList = rawArticlesList.filter((article: any) =>
    Boolean(getSafeCanonicalArticlePath(article)),
  );
  const deepDiveArticles = rawDeepDiveArticles.filter((article: any) =>
    Boolean(getSafeCanonicalArticlePath(article)),
  );

  const total =
    (articlesData as any)?.total ??
    (Array.isArray(articlesData) ? articlesData.length : 0);
  const totalPages = Math.ceil(total / 50);

  // Editorial split: lead + 2 secondary + rest of feed
  const isFiltered = !!(activeCategory || activeTag || searchTerm);
  const leadArticle =
    !isFiltered && articlesList.length > 0 ? articlesList[0] : null;
  const secondaryArticles =
    !isFiltered && articlesList.length > 1 ? articlesList.slice(1, 3) : [];
  const feedArticles =
    !isFiltered && articlesList.length > 3
      ? articlesList.slice(3)
      : articlesList;

  const latestPublishedAt = useMemo(() => {
    const first = articlesList[0];
    const publishedAt = getSafeIsoDate(first?.publishedAt);
    return publishedAt ? new Date(publishedAt) : null;
  }, [articlesList]);

  // Most-read: real viewCount only, hidden when filtered
  const mostReadArticles = useMemo(() => {
    if (isFiltered) return [];
    return [...articlesList]
      .filter((a: any) => (a.viewCount ?? 0) > 0)
      .sort((a: any, b: any) => (b.viewCount ?? 0) - (a.viewCount ?? 0))
      .slice(0, 5);
  }, [articlesList, isFiltered]);

  // Tag frequency from current page
  const tagCountMap = useMemo(() => {
    const counts = new Map<string, { tag: any; count: number }>();
    for (const article of articlesList) {
      for (const tag of Array.isArray(article.tags) ? article.tags : []) {
        const existing = counts.get(tag.slug);
        if (existing) {
          existing.count++;
        } else {
          counts.set(tag.slug, { tag, count: 1 });
        }
      }
    }
    return counts;
  }, [articlesList]);

  const visibleTags = Array.from(tagCountMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const handlePathway = (pathway: { tag?: string; categoryId?: string }) => {
    setActiveCategory(pathway.categoryId ?? null);
    setActiveTag(pathway.tag ?? null);
  };

  const categoryFilters = [
    { id: null, label: "ข่าวทั้งหมด", helper: "ทุกหมวด" },
    ...((categoriesData ?? [])
      .filter((c) => (c.articleCount ?? 0) > 0)
      .map((c) => ({
        id: c.slug || c.id,
        label: c.name,
        helper: `${c.articleCount ?? 0} บทความ`,
      }))),
  ];

  const siteUrl = CANONICAL_PRODUCTION_ORIGIN;
  const logoPath = "/logo.png";
  const logoUrl = `${siteUrl}${logoPath}`;
  const homeTitle = "Agent2Day | ศูนย์รวมข่าวสาร AI และเทคโนโลยี";
  const homeDescription =
    "ติดตามข่าวสารเด่นของวงการ AI จากทั่วทุกมุมโลก แปลและสรุปผลด้วยปัญญาประดิษฐ์อัตโนมัติ";
  const canonicalNewsItems = articlesList.slice(0, 20).flatMap((article: any) => {
    const path = getSafeCanonicalArticlePath(article);
    return path ? [{ article, path }] : [];
  });

  const homeJsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Agent2Day",
      url: siteUrl,
      inLanguage: "th-TH",
      publisher: {
        "@type": "Organization",
        name: "Agent2Day",
        url: siteUrl,
        logo: { "@type": "ImageObject", url: logoUrl },
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: homeTitle,
      description: homeDescription,
      url: siteUrl,
      inLanguage: "th-TH",
      isPartOf: { "@type": "WebSite", name: "Agent2Day", url: siteUrl },
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: canonicalNewsItems.map(({ article, path }, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `${siteUrl}${path}`,
        name: article.title,
      })),
    },
  ];

  const themeLabel = mounted
    ? `เปลี่ยนธีม (ปัจจุบัน: ${resolvedTheme === "dark" ? "มืด" : "สว่าง"})`
    : "เปลี่ยนธีม";

  // ── Freshness string — computed once, used in trust strip only ──
  const freshnessText = latestPublishedAt && !isLoading
    ? formatDistanceToNow(latestPublishedAt, { locale: th, addSuffix: true })
    : null;

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-accent">
      <Helmet>
        <title>{homeTitle}</title>
        <meta name="description" content={homeDescription} />
        <meta name="robots" content="index,follow,max-image-preview:large" />
        <link rel="canonical" href={siteUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:title" content={homeTitle} />
        <meta property="og:description" content={homeDescription} />
        <meta property="og:url" content={siteUrl} />
        <meta property="og:image" content={logoUrl} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={homeTitle} />
        <meta name="twitter:description" content={homeDescription} />
        <meta name="twitter:image" content={logoUrl} />
        <script type="application/ld+json">{JSON.stringify(homeJsonLd)}</script>
      </Helmet>

      {/* ─── Sticky header ─── */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <img
              src={logoPath}
              width={44}
              height={44}
              alt=""
              className="h-11 w-11 shrink-0 rounded-xl object-contain"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <span className="block truncate text-sm font-extrabold tracking-tight text-foreground">
                Agent2Day
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                อัปเดต AI ทุกวัน แบบเข้าใจง่าย
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              className="h-11 w-11 rounded-md text-foreground hover:bg-muted"
              aria-label={themeLabel}
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="h-5 w-5 text-amber-400 transition-colors" />
              ) : (
                <Moon className="h-5 w-5 text-foreground transition-colors" />
              )}
            </Button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-[74rem] px-4 py-4 sm:py-6 md:py-8">

        {/* One desktop-only sticky rail outside the editorial container. */}
        {!isFiltered && (
          <aside
            className="absolute inset-y-0 right-full mr-6 hidden w-40 min-[1600px]:block"
            aria-label="โฆษณาด้านซ้าย"
          >
            <div className="sticky top-24">
              <AdSlotView placement="left_rail" />
            </div>
          </aside>
        )}

        {/* One brand anchor lives in the sticky header; the masthead is editorial context only. */}
        <div className="section-rule mb-4 border-b pb-3 sm:mb-5 sm:pb-5">
          <div className="min-w-0">
            <time
              dateTime={new Date().toISOString().slice(0, 10)}
              className="text-[11px] text-muted-foreground sm:text-xs"
            >
              {format(new Date(), "EEEE d MMMM yyyy", { locale: th })}
            </time>
            <h1 className="masthead-h1 mt-1 text-3xl leading-tight text-foreground sm:mt-1.5 sm:text-4xl md:text-5xl">
              ทันข่าว ทันโลก AI
            </h1>
          </div>

          {/* ─── Editorial trust strip ───
              Compact, scannable, icon-supported. Freshness here (not in masthead row).
              Audit fix: removed duplicate formatDistanceToNow from top bar.
          */}
          <div
            className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted-foreground sm:mt-3 sm:gap-x-5 sm:text-xs"
            aria-label="มาตรฐานบรรณาธิการ"
          >
            <span className="hidden items-center gap-1.5 sm:flex">
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              สรุปจากแหล่งข่าวต่างประเทศ
            </span>
            <span className="hidden items-center gap-1.5 sm:flex">
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              เรียบเรียงและตรวจทานโดยทีม Agent2Day
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              มีแหล่งอ้างอิงให้ตรวจสอบ
            </span>
            {freshnessText && latestPublishedAt && (
              <span className="hidden items-center gap-1.5 sm:flex">
                <Clock
                  className="h-3.5 w-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <time dateTime={latestPublishedAt.toISOString()}>
                  อัปเดตล่าสุด {freshnessText}
                </time>
              </span>
            )}
          </div>

          <details className="mt-1 border-t border-border/70 pt-1 sm:mt-3 sm:pt-3">
            <summary
              className="inline-flex min-h-[44px] cursor-pointer items-center text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              aria-controls={editorialStandardsId}
            >
              มาตรฐานการคัดข่าว
            </summary>
            <div
              id={editorialStandardsId}
              className="thai-reading mt-2 grid gap-3 text-sm text-muted-foreground sm:grid-cols-3"
            >
              <p>
                <strong className="font-semibold text-foreground">คัดจากแหล่งต้นทาง</strong>{" "}
                ตรวจชื่อสำนักข่าว วันที่เผยแพร่ และบริบทก่อนนำมาสรุป
              </p>
              <p>
                <strong className="font-semibold text-foreground">เรียบเรียงเพื่อผู้อ่านไทย</strong>{" "}
                แยกข้อเท็จจริง ผลกระทบ และคำอธิบายให้สแกนได้เร็ว
              </p>
              <p>
                <strong className="font-semibold text-foreground">เปิดทางตรวจสอบ</strong>{" "}
                แสดงแหล่งอ้างอิงเมื่อมีข้อมูล เพื่อให้ย้อนอ่านต่อได้
              </p>
            </div>
          </details>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
          {/* ─── Main content column ─── */}
          <section className="min-w-0" aria-label="เนื้อหาข่าว">

            {/* Active-filter banner ─ audit fix: remove button height lifted to min-h-[44px] */}
            {activeTag && (
              <div
                className="mb-4 flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm"
                role="status"
                aria-live="polite"
              >
                <Tag className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  กำลังดูแท็ก: <strong>{activeTag}</strong>
                </span>
                {/* Audit fix: was min-h-[36px], now min-h-[44px] */}
                <button
                  type="button"
                  className="ml-auto min-h-[44px] px-3 text-xs font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  onClick={() => setActiveTag(null)}
                  aria-label={`ลบแท็ก ${activeTag} ออกจากตัวกรอง`}
                >
                  เอาออก
                </button>
              </div>
            )}

            {/* ─── State: fetch error ─── */}
            {isArticlesError ? (
              <div
                className="flex flex-col items-center rounded-lg border border-destructive/30 bg-destructive/5 px-6 py-12 text-center"
                role="alert"
                aria-live="assertive"
              >
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-destructive/30 text-destructive">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-semibold text-foreground">
                  โหลดข่าวไม่สำเร็จ
                </h2>
                <p className="thai-reading mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                  เชื่อมต่อกับเซิร์ฟเวอร์ไม่ได้ในขณะนี้
                  ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-5 h-11 min-w-[7rem] gap-2 rounded-md"
                  onClick={() => refetchArticles()}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  ลองอีกครั้ง
                </Button>
              </div>
            ) : isLoading ? (
              /* ─── State: loading skeleton ─── */
              <div className="space-y-5" aria-busy="true" aria-label="กำลังโหลดข่าว">
                <div className="overflow-hidden rounded-xl border bg-card">
                  <div className="aspect-[16/7] w-full animate-pulse bg-muted" />
                  <div className="space-y-3 p-5">
                    <div className="h-5 w-1/4 animate-pulse rounded bg-muted" />
                    <div className="h-8 w-3/4 animate-pulse rounded bg-muted" />
                    <div className="h-4 w-full animate-pulse rounded bg-muted" />
                    <div className="h-4 w-5/6 animate-pulse rounded bg-muted" />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {[1, 2].map((item) => (
                    <Card key={item} className="overflow-hidden border bg-card">
                      <div className="aspect-video animate-pulse bg-muted" />
                      <CardContent className="space-y-3 p-4">
                        <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
                        <div className="h-3 w-full animate-pulse rounded bg-muted" />
                      </CardContent>
                    </Card>
                  ))}
                </div>
                {[1, 2].map((item) => (
                  <Card key={item} className="overflow-hidden border bg-card">
                    <div className="grid min-w-0 gap-4 p-4 md:grid-cols-[14rem_minmax(0,1fr)]">
                      <div className="aspect-video animate-pulse rounded-md bg-muted" />
                      <CardContent className="min-w-0 space-y-3 p-0">
                        <div className="h-5 w-3/4 animate-pulse rounded bg-muted" />
                        <div className="h-3 w-full animate-pulse rounded bg-muted" />
                        <div className="h-3 w-5/6 animate-pulse rounded bg-muted" />
                      </CardContent>
                    </div>
                  </Card>
                ))}
              </div>
            ) : articlesList.length === 0 ? (
              /* ─── State: empty ─── */
              <div
                className="flex flex-col items-center rounded-lg border bg-card px-6 py-12 text-center"
                role="status"
                aria-live="polite"
              >
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-dashed text-muted-foreground">
                  <SearchX className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-semibold">
                  {isFiltered
                    ? "ไม่พบบทความที่ตรงกับเงื่อนไข"
                    : "ยังไม่มีบทความที่เผยแพร่"}
                </h2>
                <p className="thai-reading mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                  {isFiltered
                    ? "ลองเปลี่ยนคำค้นหา หรือเลือกหมวดหมู่ / แท็กอื่นเพื่อดูข่าวเพิ่มเติม"
                    : "ระบบกำลังรวบรวมข่าวจากแหล่งต่างประเทศ โปรดกลับมาตรวจสอบอีกครั้งในภายหลัง"}
                </p>
                {isFiltered && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-5 h-11 min-w-[10rem] gap-2 rounded-md"
                    onClick={clearFilters}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    ล้างตัวกรอง ดูข่าวทั้งหมด
                  </Button>
                )}
              </div>
            ) : (
              <>
                {/* ─── Editorial module — lead + secondary ─── */}
                {!isFiltered && leadArticle && (
                  <section aria-label="ข่าวเด่น" className="mb-8">
                    <ArticleCard
                      article={leadArticle}
                      layout="lead"
                      onTagClick={setActiveTag}
                    />
                    {secondaryArticles.length > 0 && (
                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        {secondaryArticles.map((article: any) => (
                          <ArticleCard
                            key={article.id}
                            article={article}
                            layout="card"
                            onTagClick={setActiveTag}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* ─── Search / filter band — below editorial ─── */}
                {/* Always visible in filtered mode; contextual divider in unfiltered */}
                <div className={`mb-6 ${!isFiltered ? "border-t pt-6" : ""}`}>
                  <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <div>
                      <label
                        htmlFor={searchId}
                        className="text-xs font-semibold text-muted-foreground"
                      >
                        ค้นหาข่าว
                      </label>
                      <div className="relative mt-1.5">
                        <Search
                          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <Input
                          id={searchId}
                          type="search"
                          placeholder="พิมพ์คำค้นหา เช่น AI, Cloud, Security..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="h-11 rounded-md pl-9 text-sm"
                          aria-label="ค้นหาข่าว"
                        />
                      </div>
                    </div>

                    {(activeCategory || activeTag || searchTerm) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-11 gap-2 rounded-md"
                        onClick={clearFilters}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        ล้างตัวกรอง
                      </Button>
                    )}
                  </div>
                </div>

                {/* Feed header */}
                <div className="mb-5 flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <Rss className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-foreground">
                      {isFiltered ? "ผลการค้นหา" : "รายการข่าวทั้งหมด"}
                    </h2>
                  </div>
                  <span className="text-xs text-muted-foreground" aria-live="polite">
                    {(total > 0 ? total : articlesList.length).toLocaleString()} บทความ
                  </span>
                </div>

                {/* Article feed */}
                <div className="space-y-5">
                  {feedArticles.slice(0, 2).map((article: any) => (
                    <ArticleCard
                      key={article.id}
                      article={article}
                      layout="list"
                      onTagClick={setActiveTag}
                    />
                  ))}
                  {/* ─── Agent2Day Original — inline card (mobile only) ─── */}
                  {!isFiltered && deepDiveArticles.length > 0 && (() => {
                    const latestDD = deepDiveArticles[0];
                    return (
                      <div className="block lg:hidden">
                        <Link
                          href={getSafeCanonicalArticlePath(latestDD)!}
                          className="group flex gap-4 rounded-lg border bg-card p-4 transition-colors hover:border-primary/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
                            <img
                              src={latestDD.imageUrl || "/logo.png"}
                              alt={latestDD.imageUrl ? latestDD.title : ""}
                              width={80}
                              height={80}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex items-center gap-2">
                              <Badge
                                variant="secondary"
                                className="gap-1 px-1.5 py-0 text-[10px] font-medium"
                              >
                                <BookOpen className="h-2.5 w-2.5" />
                                Original
                              </Badge>
                              <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                {latestDD.estimatedReadMinutes} นาที
                              </span>
                            </div>
                            <h3 className="text-sm font-bold leading-snug text-foreground transition-colors group-hover:text-primary line-clamp-2">
                              {latestDD.title}
                            </h3>
                            <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                              อ่านเพิ่มเติม
                              <ChevronRight className="h-3 w-3" />
                            </span>
                          </div>
                        </Link>
                      </div>
                    );
                  })()}
                  {!isFiltered && feedArticles.length > 2 && (
                    <AdSlotView placement="header" />
                  )}
                  {feedArticles.slice(2).map((article: any) => (
                    <ArticleCard
                      key={article.id}
                      article={article}
                      layout="list"
                      onTagClick={setActiveTag}
                    />
                  ))}
                </div>
              </>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <nav
                className="mt-8 flex items-center justify-between border-t border-border pt-6"
                aria-label="การแบ่งหน้า"
              >
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="h-11 gap-1.5 rounded-md border-border/60 hover:bg-muted"
                  aria-label="หน้าก่อนหน้า"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>ก่อนหน้า</span>
                </Button>

                <span
                  className="text-sm font-medium text-muted-foreground"
                  aria-live="polite"
                  aria-atomic="true"
                >
                  หน้า {currentPage} จาก {totalPages}
                </span>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="h-11 gap-1.5 rounded-md border-border/60 hover:bg-muted"
                  aria-label="หน้าถัดไป"
                >
                  <span>ถัดไป</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </nav>
            )}
          </section>

          {/* ─── Right sidebar ─── */}
          {/* Keep the latest Original above the fold when one is published. */}
          <aside
            className="space-y-5 lg:sticky lg:top-24 lg:self-start"
            aria-label="แถบด้านข้าง"
          >

            {/* ─── Agent2Day Original — primary desktop discovery ─── */}
            {!isFiltered && deepDiveArticles.length > 0 && (
              <div className="rounded-xl border bg-card p-4">
                <div className="mb-3 flex items-center justify-between border-b pb-2">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                    <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                    Agent2Day Original
                  </h2>
                </div>
                <div className="space-y-3">
                  {deepDiveArticles.slice(0, 2).map((ddArticle, index) => (
                    <Link
                      key={ddArticle.id}
                      href={getSafeCanonicalArticlePath(ddArticle)!}
                      className="group block rounded-lg p-1.5 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <div className="overflow-hidden rounded-md bg-muted">
                        <img
                          src={ddArticle.imageUrl || "/logo.png"}
                          alt={ddArticle.imageUrl ? ddArticle.title : ""}
                          width={320}
                          height={213}
                          loading={index === 0 ? "eager" : "lazy"}
                          decoding="async"
                          className="aspect-[3/2] w-full object-cover transition duration-500 group-hover:scale-[1.02]"
                        />
                      </div>
                      <h3 className="mt-2 text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-primary line-clamp-2">
                        {ddArticle.title}
                      </h3>
                      <div className="mt-1.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                        <Badge
                          variant="secondary"
                          className="gap-1 px-1.5 py-0 text-[10px] font-medium"
                        >
                          <BookOpen className="h-2.5 w-2.5" />
                          Original
                        </Badge>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {ddArticle.estimatedReadMinutes} นาที
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
                <Link
                  href="/deep-dive"
                  className="mt-3 flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  ดู Original ทั้งหมด
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            )}

            {/* Category filter */}
            <div className="rounded-xl border bg-card p-4">
              <div className="mb-3 flex items-center justify-between border-b pb-2">
                <h2 className="text-sm font-bold text-foreground">หมวดข่าว</h2>
                {activeCategory && (
                  <button
                    type="button"
                    className="min-h-[44px] px-2 text-xs text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    onClick={() => setActiveCategory(null)}
                    aria-label="รีเซ็ตหมวดหมู่"
                  >
                    รีเซ็ต
                  </button>
                )}
              </div>
              <div className="space-y-0.5" role="listbox" aria-label="เลือกหมวดข่าว">
                {categoryFilters.map((cat) => {
                  const isActive = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.label}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => setActiveCategory(cat.id)}
                      className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground hover:bg-muted"
                      }`}
                    >
                      <span>
                        <span className="block text-sm font-semibold">
                          {cat.label}
                        </span>
                        <span
                          className={`block text-xs ${isActive ? "text-primary-foreground/70" : "text-muted-foreground"}`}
                        >
                          {cat.helper}
                        </span>
                      </span>
                      {isActive && (
                        <span className="text-xs font-bold" aria-hidden="true">
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {isCategoriesError && (
                <div
                  className="thai-reading mt-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-muted-foreground"
                  role="status"
                  aria-live="polite"
                >
                  <p className="font-medium text-foreground">โหลดหมวดข่าวไม่สำเร็จ</p>
                  <button
                    type="button"
                    className="mt-1 min-h-[44px] text-xs font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    onClick={() => refetchCategories()}
                  >
                    ลองโหลดหมวดอีกครั้ง
                  </button>
                </div>
              )}
            </div>

            {/* Most-read — real viewCount data */}
            {!isFiltered && (
              <div className="rounded-xl border bg-card p-4">
                <div className="mb-3 flex items-center justify-between border-b pb-2">
                  <h2 className="text-sm font-bold text-foreground">
                    อ่านมากที่สุด
                  </h2>
                  <span className="flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    7 วันล่าสุด
                  </span>
                </div>
                {mostReadArticles.length > 0 ? (
                  <ol className="space-y-2">
                    {mostReadArticles.map((article: any, index: number) => {
                      const publishedAt = getSafeIsoDate(article.publishedAt);
                      return <li key={article.id}>
                        <Link
                          href={getSafeCanonicalArticlePath(article)!}
                          className="group flex items-start gap-3 rounded-md p-1.5 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <span
                            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border bg-background text-xs font-extrabold tabular-nums text-primary"
                            aria-hidden="true"
                          >
                            {index + 1}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold leading-snug text-foreground line-clamp-2 group-hover:text-primary">
                              {article.title}
                            </span>
                            <span className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              <span>
                                {(article.viewCount || 0).toLocaleString()} ครั้ง
                              </span>
                              {publishedAt && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <time dateTime={publishedAt}>
                                    {format(new Date(publishedAt), "d MMM", { locale: th })}
                                  </time>
                                </>
                              )}
                            </span>
                          </span>
                        </Link>
                      </li>;
                    })}
                  </ol>
                ) : (
                  <p className="thai-reading text-xs text-muted-foreground">
                    สถิติการอ่านจะแสดงเมื่อมีผู้อ่านบทความ
                  </p>
                )}
              </div>
            )}

            {/* ─── สำรวจเพิ่มเติม — collapsed by default ───
                Audit fix: aria-controls wired to panel id.
                The disclosure button has min-h-[48px] — above 44px touch target.
            */}
            {!isFiltered && (
              <div className="rounded-xl border bg-card">
                <button
                  type="button"
                  id={`${exploreId}-btn`}
                  onClick={() => setExploreOpen((v) => !v)}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-xl px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  aria-expanded={exploreOpen}
                  aria-controls={exploreId}
                >
                  <h2 className="text-sm font-bold text-foreground">
                    สำรวจเพิ่มเติม
                  </h2>
                  <ChevronDown
                    className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${exploreOpen ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </button>

                {exploreOpen && (
                  <div
                    id={exploreId}
                    role="region"
                    aria-labelledby={`${exploreId}-btn`}
                    className="space-y-5 border-t px-4 pb-4 pt-3"
                  >
                    {/* Reader pathways — Thai-first labels */}
                    <div>
                      <p className="mb-2 text-xs font-semibold text-muted-foreground">
                        เส้นทางอ่าน
                      </p>
                      <ul className="space-y-0.5">
                        {READER_PATHWAYS.map((pathway) => {
                          const isActive =
                            (pathway.apply.tag && activeTag === pathway.apply.tag) ||
                            (pathway.apply.categoryId &&
                              activeCategory === pathway.apply.categoryId);
                          return (
                            <li key={pathway.id}>
                              <button
                                type="button"
                                onClick={() => handlePathway(pathway.apply)}
                                className={`group flex min-h-[44px] w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                                  isActive
                                    ? "bg-primary text-primary-foreground"
                                    : "text-foreground hover:bg-muted"
                                }`}
                                aria-pressed={Boolean(isActive)}
                              >
                                <span className="flex items-center gap-2">
                                  <BookOpen
                                    className={`h-3.5 w-3.5 shrink-0 ${isActive ? "text-primary-foreground/80" : "text-muted-foreground"}`}
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {pathway.labelTh}
                                    <span
                                      className={`ml-1.5 text-[11px] ${isActive ? "text-primary-foreground/60" : "text-muted-foreground"}`}
                                    >
                                      {pathway.labelEn}
                                    </span>
                                  </span>
                                </span>
                                <ChevronRight
                                  className={`h-4 w-4 transition-transform group-hover:translate-x-0.5 ${isActive ? "text-primary-foreground/80" : "text-muted-foreground"}`}
                                  aria-hidden="true"
                                />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    {/* Popular tags
                        Audit fix: tag buttons lifted from min-h-[36px] → min-h-[40px]
                        (36px is below the 44px ideal; 40px is acceptable for secondary
                        compact controls at this context density — trade-off documented).
                    */}
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-xs font-semibold text-muted-foreground">
                          แท็กที่พบบ่อย
                        </p>
                        {activeTag && (
                          <button
                            type="button"
                            className="min-h-[44px] px-2 text-xs text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                            onClick={() => setActiveTag(null)}
                            aria-label="รีเซ็ตแท็ก"
                          >
                            รีเซ็ต
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {visibleTags.length > 0 ? (
                          visibleTags.map(({ tag, count }) => (
                            <button
                              key={tag.slug}
                              type="button"
                              onClick={() => setActiveTag(tag.slug)}
                              aria-pressed={activeTag === tag.slug}
                              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                                activeTag === tag.slug
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "hover:border-primary/40 hover:text-primary"
                              }`}
                            >
                              {tag.name}
                              <span
                                className={`rounded px-1 py-0.5 text-[10px] font-bold tabular-nums ${
                                  activeTag === tag.slug
                                    ? "bg-primary-foreground/20 text-primary-foreground"
                                    : "bg-muted text-muted-foreground"
                                }`}
                                aria-label={`${count} บทความ`}
                              >
                                {count}
                              </span>
                            </button>
                          ))
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            แท็กจะแสดงเมื่อข่าวชุดใหม่มีข้อมูลแท็ก
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* One contextual commercial unit after all editorial wayfinding. */}
            {!isFiltered && <AdSlotView placement="sidebar_top" />}
          </aside>
        </div>

        {/* Footer inventory stays available without reserving space when empty. */}
        <AdSlotView placement="footer" className="mt-8" />
      </main>
    </div>
  );
}
