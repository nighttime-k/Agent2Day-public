import { useEffect, useState } from "react";
import { Link } from "wouter";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { ArrowLeft, BookOpen, Calendar, Clock, Moon, Sun, User } from "lucide-react";
import { Helmet } from "react-helmet-async";
import { useTheme } from "next-themes";
import { useListArticles, type Article } from "@workspace/api-client-react";
import {
  CANONICAL_PRODUCTION_ORIGIN,
  selectArticlePresentation,
} from "@workspace/article-presentation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type DeepDiveListItem = {
  article: Article;
  href: string;
  presentation: ReturnType<typeof selectArticlePresentation>;
};

function toDeepDiveListItem(article: Article): DeepDiveListItem | null {
  try {
    const presentation = selectArticlePresentation(article);
    if (presentation.contentType !== "deep_dive" || !presentation.canonicalPath) return null;
    return { article, href: presentation.canonicalPath, presentation };
  } catch {
    return null;
  }
}

export default function DeepDiveList() {
  const [mounted, setMounted] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const { data, isLoading, isError, refetch } = useListArticles({
    contentType: "deep_dive",
    status: "published",
    limit: 50,
    page: 1,
  });

  useEffect(() => setMounted(true), []);

  const articles = ((data as { articles?: Article[] } | undefined)?.articles ?? []).flatMap(
    (article) => {
      const item = toDeepDiveListItem(article);
      return item ? [item] : [];
    },
  );
  const siteUrl = CANONICAL_PRODUCTION_ORIGIN;
  const pageTitle = "Agent2Day Original | บทความเชิงลึกด้าน AI และเทคโนโลยี";
  const pageDescription = "บทความเชิงลึกจากทีม Agent2Day วิเคราะห์ AI เทคโนโลยี ธุรกิจ และผลกระทบที่ควรรู้ พร้อมแหล่งอ้างอิงตรวจสอบได้";
  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: pageTitle,
    description: pageDescription,
    url: `${siteUrl}/deep-dive`,
    inLanguage: "th-TH",
    mainEntity: {
      "@type": "ItemList",
      itemListElement: articles.map(({ href, presentation }, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `${siteUrl}${href}`,
        name: presentation.visibleTitle,
      })),
    },
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-accent">
      <Helmet>
        <title>{pageTitle}</title>
        <meta name="description" content={pageDescription} />
        <meta name="robots" content="index,follow,max-image-preview:large" />
        <link rel="canonical" href={`${siteUrl}/deep-dive`} />
        <meta property="og:type" content="website" />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={pageDescription} />
        <meta property="og:url" content={`${siteUrl}/deep-dive`} />
        <meta property="og:image" content={`${siteUrl}/logo.png`} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={pageTitle} />
        <meta name="twitter:description" content={pageDescription} />
        <script type="application/ld+json">{JSON.stringify(itemListJsonLd)}</script>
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
          <Button variant="ghost" size="icon" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} className="h-11 w-11 rounded-lg" aria-label={resolvedTheme === "dark" ? "เปลี่ยนเป็นธีมสว่าง" : "เปลี่ยนเป็นธีมมืด"}>
            {mounted && resolvedTheme === "dark" ? <Sun className="h-5 w-5 text-amber-500" /> : <Moon className="h-5 w-5" />}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8 lg:py-10">
        <Link href="/" className="mb-6 inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <ArrowLeft className="h-4 w-4" /> กลับไปหน้าข่าว
        </Link>

        <header className="mb-8 border-b pb-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><BookOpen className="h-5 w-5" /></div>
            <div>
              <h1 className="text-balance text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">Agent2Day Original</h1>
              <p className="thai-reading mt-1 max-w-2xl text-sm text-muted-foreground">บทความเชิงลึกที่เรียบเรียงจากแหล่งข้อมูลตรวจสอบได้ เพื่อมองเทคโนโลยีให้ไกลกว่าพาดหัวข่าว</p>
            </div>
          </div>
        </header>

        {isLoading ? (
          <div className="space-y-6" aria-busy="true" aria-label="กำลังโหลดบทความ Original">
            <Skeleton className="aspect-[16/7] w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        ) : isError ? (
          <div role="alert" className="border-y py-12 text-center">
            <h2 className="font-semibold">โหลดบทความ Original ไม่สำเร็จ</h2>
            <p className="mt-2 text-sm text-muted-foreground">ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>
            <Button variant="outline" className="mt-5 min-h-11" onClick={() => void refetch()}>ลองอีกครั้ง</Button>
          </div>
        ) : articles.length === 0 ? (
          <div className="flex flex-col items-center border-y px-6 py-16 text-center">
            <BookOpen className="mb-3 h-10 w-10 text-muted-foreground" />
            <h2 className="text-base font-semibold">ยังไม่มีบทความ Original ที่เผยแพร่</h2>
            <p className="thai-reading mx-auto mt-2 max-w-sm text-sm text-muted-foreground">เมื่อทีมบรรณาธิการเผยแพร่บทความยาว บทความจะปรากฏที่หน้านี้</p>
          </div>
        ) : (
          <div className="space-y-6">
            {articles.map(({ article, href, presentation }, index) => {
              return (
                <Link key={article.id} href={href} className="group block overflow-hidden rounded-xl border bg-card transition-colors hover:border-primary/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  <div className={`grid min-w-0 ${index === 0 ? "md:grid-cols-1" : "md:grid-cols-[20rem_minmax(0,1fr)]"}`}>
                    <div className={`overflow-hidden bg-muted ${index === 0 ? "aspect-[16/7]" : "aspect-[16/9] md:aspect-auto md:min-h-56"}`}>
                      <img src={article.imageUrl || "/logo.png"} alt={article.imageUrl ? presentation.visibleTitle : ""} width={index === 0 ? 1280 : 640} height={index === 0 ? 560 : 360} loading={index === 0 ? "eager" : "lazy"} decoding="async" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
                    </div>
                    <div className="flex min-w-0 flex-col justify-center p-5 md:p-6">
                      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
                        <Badge className="gap-1.5 border-primary/15 bg-accent text-primary hover:bg-accent"><BookOpen className="h-3 w-3" /> Original</Badge>
                        {presentation.publishedAt ? <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" /><time dateTime={presentation.publishedAt}>{format(new Date(presentation.publishedAt), "d MMM yyyy", { locale: th })}</time></span> : null}
                        <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> อ่าน {article.estimatedReadMinutes || 1} นาที</span>
                        <span className="hidden items-center gap-1.5 sm:flex"><User className="h-3.5 w-3.5" /> {presentation.authorName}</span>
                      </div>
                      <h2 className={`break-words text-pretty font-bold leading-snug tracking-tight transition-colors group-hover:text-primary ${index === 0 ? "text-2xl sm:text-3xl md:text-4xl" : "text-xl"}`}>{presentation.visibleTitle}</h2>
                      {presentation.visibleSummary ? <p className="thai-reading mt-3 text-sm text-muted-foreground line-clamp-3">{presentation.visibleSummary}</p> : null}
                      {presentation.tags.length ? <div className="mt-4 flex flex-wrap gap-1.5">{presentation.tags.slice(0, 4).map((tag) => <Badge key={tag} variant="outline" className="text-[11px] font-medium">{tag}</Badge>)}</div> : null}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
