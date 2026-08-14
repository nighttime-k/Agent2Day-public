import { Link } from "wouter";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { Calendar, ExternalLink, Eye, Tag, Volume2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  CANONICAL_PRODUCTION_ORIGIN,
  getCanonicalArticlePath,
  toAbsoluteHttpUrl,
  toIsoDate,
} from "@workspace/article-presentation";

interface ArticleCardProps {
  article: {
    id: string;
    title: string;
    slug: string;
    summary: string;
    imageUrl?: string | null;
    audioUrl?: string | null;
    categoryName?: string | null;
    sourceTitle?: string | null;
    sourceUrl?: string | null;
    tags?: Array<{ name: string; slug: string }>;
    viewCount?: number;
    publishedAt?: string;
  };
  layout?: "card" | "list" | "lead";
  onTagClick?: (tagSlug: string) => void;
}

// Subtle diagonal hash for missing-image fallback — no icon, no gradient text.
const FALLBACK_PATTERN =
  "linear-gradient(135deg, var(--color-muted) 0%, color-mix(in oklch, var(--color-muted) 85%, var(--color-card)) 100%)";

/** Renders a source attribution link when URL+title are both present,
 *  or a plain text fallback when only a title is available.
 *  Never shows a broken "ที่มา:" label with no information. */
function SourceAttribution({
  sourceUrl,
  sourceTitle,
  compact = false,
}: {
  sourceUrl?: string | null;
  sourceTitle?: string | null;
  compact?: boolean;
}) {
  const safeSourceUrl = toAbsoluteHttpUrl(CANONICAL_PRODUCTION_ORIGIN, sourceUrl);
  const normalizedSourceTitle = typeof sourceTitle === "string" ? sourceTitle.trim() : "";

  if (safeSourceUrl && normalizedSourceTitle) {
    return (
      <a
        href={safeSourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => event.stopPropagation()}
        className="inline-flex min-w-0 max-w-full flex-1 basis-40 items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        aria-label={`ที่มา: ${normalizedSourceTitle} (เปิดในแท็บใหม่)`}
      >
        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
        {/* compact=true: always show name, not the word "ที่มา" — avoids ambiguity */}
        <span className="truncate">{normalizedSourceTitle}</span>
      </a>
    );
  }
  if (normalizedSourceTitle) {
    // compact and non-compact: always show the name, prefix "ที่มา:" in non-compact
    return (
      <span className="block min-w-0 max-w-full flex-1 basis-40 truncate font-medium text-muted-foreground">
        {compact ? normalizedSourceTitle : `ที่มา: ${normalizedSourceTitle}`}
      </span>
    );
  }
  // No source info at all — render nothing rather than "ที่มา: -"
  return null;
}

export function ArticleCard({ article, layout = "card", onTagClick }: ArticleCardProps) {
  let articleHref: string | null = null;
  let publishedAt: string | null = null;
  try {
    articleHref = getCanonicalArticlePath(article);
  } catch {
    // A malformed legacy slug must never become a link to an unrelated page.
  }
  try {
    publishedAt = toIsoDate(article.publishedAt);
  } catch {
    // Omit malformed legacy dates while keeping the otherwise valid card available.
  }

  if (!articleHref) return null;

  const formattedDate = publishedAt
    ? format(new Date(publishedAt), "d MMM yyyy", { locale: th })
    : null; // null so we can skip the date block entirely if missing
  const tags = Array.isArray(article.tags) ? article.tags.slice(0, layout === "list" ? 4 : 3) : [];

  const handleTagClick = (tagSlug: string) => {
    if (onTagClick) {
      onTagClick(tagSlug);
      return;
    }

    window.location.href = `/?tag=${encodeURIComponent(tagSlug)}`;
  };

  if (layout === "lead") {
    return (
      <article className="group relative min-w-0 max-w-full overflow-hidden rounded-xl border bg-card transition duration-200 hover:border-primary/35 hover:shadow-sm">
        <Link
          href={articleHref}
          className="relative block overflow-hidden bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {article.imageUrl ? (
            <img
              src={article.imageUrl}
              alt={article.title}
              width={1280}
              height={720}
              className="aspect-[16/7] w-full object-cover transition duration-500 group-hover:scale-[1.02]"
              loading="eager"
              fetchPriority="high"
              decoding="async"
            />
          ) : (
            <div
              className="flex aspect-[16/7] w-full items-end justify-start p-5"
              style={{ backgroundImage: FALLBACK_PATTERN }}
              aria-label="ไม่มีภาพประกอบ"
            >
              <span className="rounded bg-background/80 px-2 py-1 text-[10px] font-semibold text-muted-foreground">
                ไม่มีภาพประกอบ
              </span>
            </div>
          )}
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-4">
            {article.categoryName && (
              <Badge className="border border-white/50 bg-card/92 text-foreground shadow-sm backdrop-blur-sm hover:bg-card">
                {article.categoryName}
              </Badge>
            )}
            {article.audioUrl && (
              <Badge className="ml-auto gap-1 border-0 bg-primary text-primary-foreground hover:bg-primary">
                <Volume2 className="h-3 w-3" /> มีเสียงอ่าน
              </Badge>
            )}
          </div>
        </Link>
        <div className="p-5">
          {/* Metadata row: category · date · views · source */}
          <div className="mb-2.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
            {article.categoryName && (
              <span className="font-semibold text-primary">{article.categoryName}</span>
            )}
            {formattedDate && (
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <time dateTime={publishedAt ?? undefined}>{formattedDate}</time>
              </span>
            )}
            {(article.viewCount ?? 0) > 0 && (
              <span className="flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                {(article.viewCount ?? 0).toLocaleString()} ครั้ง
              </span>
            )}
            <SourceAttribution
              sourceUrl={article.sourceUrl}
              sourceTitle={article.sourceTitle}
              compact={false}
            />
          </div>
          <Link
            href={articleHref}
            className="block min-w-0 max-w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <h2 className="max-w-full break-words text-balance text-3xl font-bold leading-snug tracking-tight transition-colors group-hover:text-primary md:text-4xl">
              {article.title}
            </h2>
          </Link>
          <p className="thai-reading mt-3 text-sm leading-relaxed text-muted-foreground line-clamp-3">
            {article.summary}
          </p>
          {tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
              {tags.map((tag) => (
                <button
                  key={tag.slug}
                  type="button"
                  onClick={() => handleTagClick(tag.slug)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-md border bg-muted/35 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/35 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Tag className="h-3 w-3" />
                  {tag.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </article>
    );
  }

  return (
    <Card
      className={`group min-w-0 max-w-full overflow-hidden border bg-card transition duration-200 hover:border-primary/35 ${
        layout === "list" ? "rounded-lg" : "flex h-full flex-col rounded-xl"
      }`}
    >
      <div className={layout === "list" ? "grid min-w-0 gap-4 p-4 md:grid-cols-[14rem_minmax(0,1fr)]" : "flex h-full flex-col"}>
        <Link
          href={articleHref}
          className={`relative block min-w-0 overflow-hidden bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
            layout === "list" ? "aspect-[16/9] rounded-md" : "aspect-[16/9]"
          }`}
        >
          {article.imageUrl ? (
            <img
              src={article.imageUrl}
              alt={article.title}
              width={640}
              height={360}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div
              className="flex h-full w-full items-end justify-start p-4"
              style={{ backgroundImage: FALLBACK_PATTERN }}
              aria-label="ไม่มีภาพประกอบ"
            >
              <span className="rounded bg-background/80 px-2 py-1 text-[10px] font-semibold text-muted-foreground">
                ไม่มีภาพประกอบ
              </span>
            </div>
          )}
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
            {article.categoryName && (
              <Badge className="border border-white/50 bg-card/92 text-foreground shadow-sm backdrop-blur-sm hover:bg-card">
                {article.categoryName}
              </Badge>
            )}
            {article.audioUrl && (
              <Badge className="ml-auto gap-1 border-0 bg-primary text-primary-foreground hover:bg-primary">
                <Volume2 className="h-3 w-3" /> มีเสียงอ่าน
              </Badge>
            )}
          </div>
        </Link>

        <CardContent className={`flex min-w-0 flex-1 flex-col ${layout === "list" ? "p-0" : "p-4"}`}>
          <div className="min-w-0 flex-1">
            {/* Metadata row: date · views · source */}
            <div className="mb-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {formattedDate && (
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <time dateTime={publishedAt ?? undefined}>{formattedDate}</time>
                </span>
              )}
              {(article.viewCount ?? 0) > 0 && (
                <span className="flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  {(article.viewCount ?? 0).toLocaleString()}
                </span>
              )}
              <SourceAttribution
                sourceUrl={article.sourceUrl}
                sourceTitle={article.sourceTitle}
                compact={true}
              />
            </div>

            <Link
              href={articleHref}
              className="block min-w-0 max-w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <h3 className={`${layout === "list" ? "text-xl" : "text-base"} max-w-full break-words text-pretty font-bold leading-snug tracking-tight transition-colors group-hover:text-primary`}>
                {article.title}
              </h3>
            </Link>

            <p className={`thai-reading mt-2 max-w-full break-words text-sm text-muted-foreground ${layout === "list" ? "text-pretty" : "line-clamp-3"}`}>
              {article.summary}
            </p>
          </div>

          {tags.length > 0 && (
            <div className="mt-4 flex min-w-0 flex-wrap items-center gap-2 border-t pt-3">
              {tags.map((tag) => (
                <button
                  key={tag.slug}
                  type="button"
                  onClick={() => handleTagClick(tag.slug)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-md border bg-muted/35 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/35 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Tag className="h-3 w-3" />
                  {tag.name}
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </div>
    </Card>
  );
}
