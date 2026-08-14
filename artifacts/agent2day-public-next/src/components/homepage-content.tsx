import Link from "next/link";
import type { PublicArticleDto } from "@workspace/api-zod";
import { getCanonicalArticlePath } from "@workspace/article-presentation";

import { safePublicContentUrl } from "../lib/content-url";
import { formatPublicDate } from "../lib/format/date";
import { buildHomepageFeedJsonLd } from "../lib/seo/homepage-json-ld";
import type { HomepageFeedData } from "../lib/server/homepage";
import type { HomepageParams } from "../lib/server/homepage-params";
import { buildHomepageHref } from "../lib/server/homepage-params";
import { JsonLdScript } from "./json-ld-script";

// ─── Helpers ────────────────────────────────────────────────────────────────

function articlePath(article: PublicArticleDto): string {
  const path = getCanonicalArticlePath(article);
  if (!path) throw new Error("Homepage article has no validated canonical path");
  return path;
}

function safePath(article: PublicArticleDto): string | null {
  try {
    return getCanonicalArticlePath(article);
  } catch {
    return null;
  }
}

/** Extract unique tags from a list of articles for the tag cloud. */
function extractTagCloud(
  articles: PublicArticleDto[],
  max = 10,
): { name: string; slug: string; count: number }[] {
  const map = new Map<string, { name: string; slug: string; count: number }>();
  for (const article of articles) {
    for (const tag of article.tags ?? []) {
      const existing = map.get(tag.slug);
      if (existing) {
        existing.count++;
      } else {
        map.set(tag.slug, { name: tag.name, slug: tag.slug, count: 1 });
      }
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, max);
}

// ─── Sub-components ─────────────────────────────────────────────────────────

function ArticleMeta({ article }: { article: PublicArticleDto }) {
  const date = formatPublicDate(article.publishedAt);
  return (
    <p className="hv2-hero-meta">
      {article.category?.name ? (
        <span className="hv2-hero-cat">{article.category.name}</span>
      ) : null}
      {date ? (
        <time dateTime={article.publishedAt ?? undefined}>{date}</time>
      ) : null}
      {article.estimatedReadMinutes ? (
        <span>อ่าน {article.estimatedReadMinutes} นาที</span>
      ) : null}
    </p>
  );
}

function CardMeta({ article }: { article: PublicArticleDto }) {
  const date = formatPublicDate(article.publishedAt);
  return (
    <p className="hv2-card-meta">
      {article.category?.name ? (
        <span className="hv2-card-cat">{article.category.name}</span>
      ) : null}
      {date ? (
        <time dateTime={article.publishedAt ?? undefined}>{date}</time>
      ) : null}
    </p>
  );
}

// ─── Hero ───────────────────────────────────────────────────────────────────

function HeroCard({ article }: { article: PublicArticleDto }) {
  const imageUrl = safePublicContentUrl(article.imageUrl);
  const path = articlePath(article);
  return (
    <article className="hv2-hero" aria-labelledby="hv2-hero-heading">
      {imageUrl ? (
        <img
          className="hv2-hero-img"
          src={imageUrl}
          alt={`ภาพประกอบ: ${article.title}`}
          width="1200"
          height="675"
          loading="eager"
          fetchPriority="high"
          decoding="async"
        />
      ) : null}
      <div className="hv2-hero-body">
        <p className="hv2-hero-kicker">เรื่องสำคัญวันนี้</p>
        <ArticleMeta article={article} />
        <h2 id="hv2-hero-heading" className="hv2-hero-h2">
          <Link href={path}>{article.title}</Link>
        </h2>
        {article.summary.trim() ? (
          <p className="hv2-hero-summary">{article.summary}</p>
        ) : null}
        <Link className="hv2-hero-link" href={path}>
          อ่านข่าวฉบับเต็ม <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

// ─── Article card ────────────────────────────────────────────────────────────

function ArticleCard({ article }: { article: PublicArticleDto }) {
  const imageUrl = safePublicContentUrl(article.imageUrl);
  const path = safePath(article);
  if (!path) return null;
  return (
    <article className="hv2-card">
      <div className="hv2-card-body">
        <CardMeta article={article} />
        <h3 className="hv2-card-h3">
          <Link href={path}>{article.title}</Link>
        </h3>
        {article.summary.trim() ? (
          <p className="hv2-card-summary">{article.summary}</p>
        ) : null}
      </div>
      {imageUrl ? (
        <div className="hv2-card-img-wrap">
          <img
            className="hv2-card-img"
            src={imageUrl}
            alt=""
            width="288"
            height="180"
            loading="lazy"
            decoding="async"
          />
        </div>
      ) : null}
    </article>
  );
}

// ─── Feed section ────────────────────────────────────────────────────────────

function FeedSection({
  articles,
  isFiltered,
}: {
  articles: PublicArticleDto[];
  isFiltered: boolean;
}) {
  if (articles.length === 0) return null;
  return (
    <section aria-label={isFiltered ? "ผลการค้นหา" : "รายการข่าว"}>
      <ol className="hv2-feed" style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {articles.map((article) => (
          <li key={article.id}>
            <ArticleCard article={article} />
          </li>
        ))}
      </ol>
    </section>
  );
}

// ─── Empty state ─────────────────────────────────────────────────────────────

function EmptyState({
  isFiltered,
  clearHref,
}: {
  isFiltered: boolean;
  clearHref: string;
}) {
  return (
    <div className="hv2-empty" role="status" aria-live="polite">
      <div className="hv2-empty-icon" aria-hidden="true">🔍</div>
      <h2>
        {isFiltered ? "ไม่พบบทความที่ตรงกับเงื่อนไข" : "ยังไม่มีบทความที่เผยแพร่"}
      </h2>
      <p>
        {isFiltered
          ? "ลองเปลี่ยนคำค้นหา หรือเลือกหมวดหมู่ / แท็กอื่นเพื่อดูข่าวเพิ่มเติม"
          : "ระบบกำลังรวบรวมข่าวจากแหล่งต่างประเทศ โปรดกลับมาตรวจสอบอีกครั้งในภายหลัง"}
      </p>
      {isFiltered ? (
        <Link href={clearHref} className="hv2-empty-link">
          ล้างตัวกรอง ดูข่าวทั้งหมด
        </Link>
      ) : null}
    </div>
  );
}

// ─── Error state ─────────────────────────────────────────────────────────────

function ErrorState() {
  return (
    <div className="hv2-error" role="alert">
      <div aria-hidden="true" style={{ fontSize: "1.75rem" }}>⚠️</div>
      <h2>โหลดข่าวไม่สำเร็จ</h2>
      <p>เชื่อมต่อกับเซิร์ฟเวอร์ไม่ได้ในขณะนี้ กรุณาลองเข้าชมอีกครั้งในภายหลัง</p>
      <Link href="/" className="hv2-error-link">
        ลองใหม่
      </Link>
    </div>
  );
}

// ─── Search form ──────────────────────────────────────────────────────────────

function SearchForm({
  currentSearch,
  isFiltered,
  clearHref,
}: {
  currentSearch: string | null;
  isFiltered: boolean;
  clearHref: string;
}) {
  return (
    <div className="hv2-search">
      <form method="get" action="/" role="search">
        <div className="hv2-search-row">
          <div className="hv2-search-input-wrap">
            <span className="hv2-search-icon" aria-hidden="true">🔍</span>
            <label htmlFor="hv2-search-input" className="skip-link">ค้นหาข่าว</label>
            <input
              id="hv2-search-input"
              className="hv2-search-input"
              type="search"
              name="search"
              defaultValue={currentSearch ?? ""}
              placeholder="พิมพ์คำค้นหา เช่น AI, Cloud, Security..."
              aria-label="ค้นหาข่าว"
              autoComplete="off"
            />
          </div>
          <button type="submit" className="hv2-search-submit">
            ค้นหา
          </button>
          {isFiltered ? (
            <Link href={clearHref} className="hv2-search-clear">
              ล้างตัวกรอง
            </Link>
          ) : null}
        </div>
      </form>
    </div>
  );
}

// ─── Filter banner ────────────────────────────────────────────────────────────

function FilterBanner({
  params,
  clearHref,
}: {
  params: HomepageParams;
  clearHref: string;
}) {
  if (!params.search && !params.tag && !params.category) return null;
  const label = params.tag
    ? `กำลังดูแท็ก: ${params.tag}`
    : params.category
      ? `กำลังดูหมวด: ${params.category}`
      : `กำลังค้นหา: ${params.search}`;
  return (
    <div className="hv2-filter-banner" role="status" aria-live="polite">
      <span className="hv2-filter-banner-label">{label}</span>
      <Link href={clearHref} className="hv2-filter-banner-clear">
        เอาออก
      </Link>
    </div>
  );
}

// ─── Pagination nav ───────────────────────────────────────────────────────────

function PaginationNav({
  page,
  totalPages,
  params,
}: {
  page: number;
  totalPages: number;
  params: HomepageParams;
}) {
  if (totalPages <= 1) return null;
  const prevHref = page > 1 ? buildHomepageHref({ ...params, page: page - 1 }) : null;
  const nextHref = page < totalPages ? buildHomepageHref({ ...params, page: page + 1 }) : null;
  return (
    <nav className="hv2-pagination" aria-label="การแบ่งหน้า">
      {prevHref ? (
        <Link href={prevHref} className="hv2-page-btn" aria-label="หน้าก่อนหน้า">
          <em className="hv2-page-arrow" aria-hidden="true">←</em>
          <span>ก่อนหน้า</span>
        </Link>
      ) : (
        <span className="hv2-page-btn" aria-disabled="true">
          <em className="hv2-page-arrow" aria-hidden="true">←</em>
          <span>ก่อนหน้า</span>
        </span>
      )}

      <span
        className="hv2-page-indicator"
        aria-live="polite"
        aria-atomic="true"
      >
        หน้า {page} จาก {totalPages}
      </span>

      {nextHref ? (
        <Link href={nextHref} className="hv2-page-btn" aria-label="หน้าถัดไป">
          <span>ถัดไป</span>
          <em className="hv2-page-arrow" aria-hidden="true">→</em>
        </Link>
      ) : (
        <span className="hv2-page-btn" aria-disabled="true">
          <span>ถัดไป</span>
          <em className="hv2-page-arrow" aria-hidden="true">→</em>
        </span>
      )}
    </nav>
  );
}

// ─── Deep Dive sidebar widget ─────────────────────────────────────────────────

function DeepDiveWidget({ articles }: { articles: PublicArticleDto[] }) {
  if (articles.length === 0) return null;
  return (
    <div className="hv2-widget" aria-labelledby="hv2-dd-heading">
      <h2 id="hv2-dd-heading" className="hv2-widget-title">
        <span aria-hidden="true">📖</span> Agent2Day Original
      </h2>
      <ul className="hv2-dd-list" style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {articles.slice(0, 2).map((article, index) => {
          const path = safePath(article);
          if (!path) return null;
          const imageUrl = safePublicContentUrl(article.imageUrl);
          return (
            <li key={article.id}>
              <Link href={path} className="hv2-dd-item" style={{ textDecoration: "none", display: "grid", gridTemplateColumns: "5rem minmax(0, 1fr)", gap: ".75rem" }}>
                <div className="hv2-dd-img-wrap">
                  {imageUrl ? (
                    <img
                      className="hv2-dd-img"
                      src={imageUrl}
                      alt=""
                      width="80"
                      height="53"
                      loading={index === 0 ? "eager" : "lazy"}
                      decoding="async"
                    />
                  ) : null}
                </div>
                <div>
                  <h3 className="hv2-dd-title">{article.title}</h3>
                  {article.estimatedReadMinutes ? (
                    <p className="hv2-dd-meta">อ่าน {article.estimatedReadMinutes} นาที</p>
                  ) : null}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href="/deep-dive" className="hv2-widget-more">
        ดู Original ทั้งหมด →
      </Link>
    </div>
  );
}

// ─── Category sidebar widget ──────────────────────────────────────────────────

function CategoryWidget({
  categories,
  activeCategory,
}: {
  categories: HomepageFeedData["categories"];
  activeCategory: string | null;
}) {
  return (
    <div className="hv2-widget" aria-labelledby="hv2-cat-heading">
      <h2 id="hv2-cat-heading" className="hv2-widget-title">หมวดข่าว</h2>
      <nav aria-label="เลือกหมวดข่าว">
        <ul className="hv2-cat-list" style={{ margin: 0, padding: 0, listStyle: "none" }}>
          <li>
            <Link
              href="/"
              className="hv2-cat-item"
              aria-current={!activeCategory ? "true" : undefined}
            >
              <span>ข่าวทั้งหมด</span>
            </Link>
          </li>
          {categories.map((cat) => (
            <li key={cat.id}>
              <Link
                href={buildHomepageHref({ category: cat.slug, page: 1 })}
                className="hv2-cat-item"
                aria-current={activeCategory === cat.slug ? "true" : undefined}
              >
                <span>{cat.name}</span>
                <span className="hv2-cat-count">{cat.articleCount}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

// ─── Tag cloud sidebar widget ─────────────────────────────────────────────────

function TagWidget({
  tags,
  activeTag,
}: {
  tags: { name: string; slug: string; count: number }[];
  activeTag: string | null;
}) {
  if (tags.length === 0) return null;
  return (
    <div className="hv2-widget" aria-labelledby="hv2-tag-heading">
      <h2 id="hv2-tag-heading" className="hv2-widget-title">แท็กที่พบบ่อย</h2>
      <div className="hv2-tag-cloud" aria-label="กรองตามแท็ก">
        {tags.map(({ name, slug, count }) => (
          <Link
            key={slug}
            href={buildHomepageHref({ tag: slug, page: 1 })}
            className="hv2-tag-btn"
            aria-current={activeTag === slug ? "true" : undefined}
          >
            {name}
            <span className="hv2-tag-count" aria-label={`${count} บทความ`}>{count}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

// ─── Masthead ─────────────────────────────────────────────────────────────────

function Masthead() {
  const dateStr = new Date().toISOString().slice(0, 10);
  // Format date in Thai locale on server
  const thaiDate = new Intl.DateTimeFormat("th-TH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(new Date());

  return (
    <div className="hv2-masthead">
      <time className="hv2-masthead-date" dateTime={dateStr}>
        {thaiDate}
      </time>
      <h1 className="hv2-masthead-h1">ทันข่าว ทันโลก AI</h1>
      <div className="hv2-trust-strip" aria-label="มาตรฐานบรรณาธิการ">
        <span><span className="hv2-trust-check" aria-hidden="true" /> สรุปจากแหล่งข่าวต่างประเทศ</span>
        <span><span className="hv2-trust-check" aria-hidden="true" /> เรียบเรียงโดยทีม Agent2Day</span>
        <span><span className="hv2-trust-check" aria-hidden="true" /> มีแหล่งอ้างอิง</span>
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function HomepageContent({
  data,
  params,
}: {
  data: HomepageFeedData | null;
  params: HomepageParams;
}) {
  // Error/loading state when data could not be fetched
  if (!data) {
    return (
      <div className="hv2-page">
        <Masthead />
        <ErrorState />
      </div>
    );
  }

  const { hero, articles, deepDives, categories, total, page, totalPages, isFiltered, notices } = data;
  const clearHref = "/";
  const visibleArticles = hero ? [hero, ...articles] : articles;
  const tags = extractTagCloud([...articles, ...(hero ? [hero] : [])]);
  const jsonLd = buildHomepageFeedJsonLd(data);

  const feedHeaderLabel = isFiltered ? "ผลการค้นหา" : "รายการข่าวทั้งหมด";

  return (
    <>
      <JsonLdScript value={jsonLd.website} />
      <JsonLdScript value={jsonLd.organization} />
      <JsonLdScript value={jsonLd.itemList} />

      <div className="hv2-page">
        <Masthead />

        {notices.length > 0 ? (
          <div className="hv2-notices" role="status" aria-label="สถานะการโหลดข้อมูล">
            {notices.map((n) => <p key={n}>{n}</p>)}
          </div>
        ) : null}

        <SearchForm
          currentSearch={params.search}
          isFiltered={isFiltered}
          clearHref={clearHref}
        />

        <FilterBanner params={params} clearHref={clearHref} />

        <div className="hv2-layout">
          {/* ── Main content column ── */}
          <section aria-label="เนื้อหาข่าว">

            {/* Hero — page 1, no filter only */}
            {hero ? <HeroCard article={hero} /> : null}

            {/* Feed header */}
            <div className="hv2-feed-header">
              <h2 className="hv2-feed-title">{feedHeaderLabel}</h2>
              <span className="hv2-feed-count" aria-live="polite">
                {(total > 0 ? total : visibleArticles.length).toLocaleString("th-TH")} บทความ
              </span>
            </div>

            {/* Articles */}
            {articles.length === 0 ? (
              <EmptyState isFiltered={isFiltered} clearHref={clearHref} />
            ) : (
              <FeedSection articles={articles} isFiltered={isFiltered} />
            )}

            {/* Pagination */}
            <PaginationNav page={page} totalPages={totalPages} params={params} />
          </section>

          {/* ── Sidebar ── */}
          <aside className="hv2-sidebar" aria-label="แถบด้านข้าง">
            <div className="hv2-sidebar-sticky">
              <DeepDiveWidget articles={deepDives} />
              <CategoryWidget categories={categories} activeCategory={params.category} />
              {tags.length > 0 ? (
                <TagWidget tags={tags} activeTag={params.tag} />
              ) : null}
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
