import type { Metadata } from "next";
import Link from "next/link";

import { JsonLdScript } from "../../components/json-ld-script";
import { CANONICAL_SITE_URL, DEFAULT_LOCALE, SITE_NAME } from "../../lib/config/site";
import { safePublicContentUrl } from "../../lib/content-url";
import { getRobotsPolicy } from "../../lib/config/robots";
import { formatPublicDate } from "../../lib/format/date";
import { getPublicDeepDives } from "../../lib/server/articles";

const title = `Deep Dive | ${SITE_NAME}`;
const description = "บทวิเคราะห์เชิงลึกด้าน AI เทคโนโลยี และผลกระทบที่ควรรู้สำหรับผู้อ่านไทยจาก Agent2Day";
const canonical = new URL("/deep-dive", CANONICAL_SITE_URL).toString();

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical },
  robots: getRobotsPolicy(),
  openGraph: { type: "website", siteName: SITE_NAME, locale: DEFAULT_LOCALE, title, description, url: canonical },
  twitter: { card: "summary", title, description },
};

export default async function DeepDiveIndexRoute() {
  const articles = await getPublicDeepDives(12);
  const itemList = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: title,
    description,
    url: canonical,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: articles.length,
      itemListElement: articles.map((article, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: new URL(`/deep-dive/${encodeURIComponent(article.slug)}`, CANONICAL_SITE_URL).toString(),
        name: article.title,
      })),
    },
  };

  return (
    <>
      <JsonLdScript value={itemList} />
      <header className="collection-header">
        <p className="content-type">Agent2Day Original</p>
        <h1>Deep Dive</h1>
        <p>บทความยาวที่พาคุณมองให้ลึกกว่าพาดหัว ทั้งบริบท หลักฐาน และผลกระทบของ AI กับเทคโนโลยีที่กำลังเปลี่ยนโลก</p>
      </header>
      {articles.length > 0 ? (
        <ul className="deep-dive-grid">
          {articles.map((article) => {
            const image = safePublicContentUrl(article.imageUrl);
            const date = formatPublicDate(article.publishedAt);
            return (
              <li key={article.id}>
                <article className="deep-dive-card">
                  {image ? <img src={image} alt="" loading="lazy" decoding="async" /> : null}
                  <div className="deep-dive-card-content">
                    <p className="article-meta">
                      {article.category?.name ?? "AI & Technology"}
                      {date ? ` · ${date}` : ""}
                      {article.estimatedReadMinutes ? ` · ${article.estimatedReadMinutes} นาที` : ""}
                    </p>
                    <h2><Link href={`/deep-dive/${encodeURIComponent(article.slug)}`}>{article.title}</Link></h2>
                    <p>{article.summary || "อ่านบทวิเคราะห์ฉบับเต็มจาก Agent2Day"}</p>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      ) : (
        <section className="empty-state" role="status">
          <h2>กำลังเตรียมบทวิเคราะห์ชิ้นถัดไป</h2>
          <p>ยังไม่มี Deep Dive ที่เผยแพร่ในข้อมูล preview ขณะนี้ โปรดกลับมาติดตามอีกครั้ง</p>
        </section>
      )}
    </>
  );
}
