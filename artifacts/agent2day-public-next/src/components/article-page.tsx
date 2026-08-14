import Link from "next/link";
import type { PublicArticleDto } from "@workspace/api-zod";
import { selectArticlePresentation } from "@workspace/article-presentation";

import { formatPublicDate } from "../lib/format/date";
import { safePublicContentUrl } from "../lib/content-url";
import { buildArticleBreadcrumbJsonLd, buildArticleJsonLd } from "../lib/seo/json-ld";
import { ArticleContent } from "./article-content";
import { JsonLdScript } from "./json-ld-script";

export function ArticlePage({ article }: { article: PublicArticleDto }) {
  const presentation = selectArticlePresentation(article);
  const heroImage = safePublicContentUrl(article.imageUrl);
  const audioUrl = safePublicContentUrl(article.audioUrl);
  const sourceUrl = safePublicContentUrl(article.sourceUrl);
  const publishedDate = formatPublicDate(presentation.publishedAt);
  const updatedDate = formatPublicDate(presentation.modifiedAt);
  const isDeepDive = presentation.contentType === "deep_dive";

  return (
    <>
      <JsonLdScript value={buildArticleJsonLd(article)} />
      <JsonLdScript value={buildArticleBreadcrumbJsonLd(article)} />
      <nav className="breadcrumbs" aria-label="เส้นทางนำทาง">
        <ol>
          <li><Link href="/">หน้าแรก</Link></li>
          {isDeepDive ? <li><Link href="/deep-dive">Deep Dive</Link></li> : null}
          <li aria-current="page">{presentation.visibleTitle}</li>
        </ol>
      </nav>
      <article className="article-detail">
        <header className="article-header">
          <p className="content-type">{isDeepDive ? "Agent2Day Deep Dive" : "ข่าว AI และเทคโนโลยี"}</p>
          <h1>{presentation.visibleTitle}</h1>
          {presentation.visibleSummary ? <p className="article-lead">{presentation.visibleSummary}</p> : null}
          <dl className="article-byline">
            <div><dt>ผู้เขียน</dt><dd>{presentation.authorName}</dd></div>
            {publishedDate ? <div><dt>เผยแพร่</dt><dd><time dateTime={presentation.publishedAt ?? undefined}>{publishedDate}</time></dd></div> : null}
            {updatedDate && updatedDate !== publishedDate ? <div><dt>อัปเดต</dt><dd><time dateTime={presentation.modifiedAt ?? undefined}>{updatedDate}</time></dd></div> : null}
            {article.estimatedReadMinutes ? <div><dt>เวลาอ่าน</dt><dd>{article.estimatedReadMinutes} นาที</dd></div> : null}
            {article.category ? <div><dt>หมวดหมู่</dt><dd>{article.category.name}</dd></div> : null}
          </dl>
          {presentation.tags.length > 0 ? (
            <ul className="tag-list" aria-label="หัวข้อที่เกี่ยวข้อง">
              {presentation.tags.map((tag) => <li key={tag}>{tag}</li>)}
            </ul>
          ) : null}
        </header>

        {heroImage ? <figure className="hero-media"><img src={heroImage} alt={presentation.visibleTitle} /></figure> : null}
        {audioUrl ? (
          <section className="audio-panel" aria-labelledby="audio-heading">
            <h2 id="audio-heading">ฟังบทความ</h2>
            <audio controls preload="metadata" aria-label={`ฟังบทความ ${presentation.visibleTitle}`}>
              <source src={audioUrl} />
            </audio>
          </section>
        ) : null}

        <ArticleContent content={article.content} format={presentation.contentFormat} />

        {sourceUrl ? (
          <footer className="source-citation">
            <h2>แหล่งข้อมูลต้นฉบับ</h2>
            <p><a href={sourceUrl} target="_blank" rel="noopener noreferrer">{article.sourceTitle?.trim() || "อ่านแหล่งข้อมูลต้นฉบับ"}</a></p>
          </footer>
        ) : null}
      </article>
      <nav className="back-navigation" aria-label="กลับไปยังรายการเนื้อหา">
        <Link href={isDeepDive ? "/deep-dive" : "/"}>{isDeepDive ? "กลับไปหน้า Deep Dive" : "กลับไปหน้าหลัก"}</Link>
      </nav>
    </>
  );
}
