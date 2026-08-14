import { createServer } from "node:http";

const port = Number(process.env.MOCK_PUBLIC_API_PORT ?? 4310);
const host = process.env.MOCK_PUBLIC_API_HOST ?? "127.0.0.1";
const mode = process.env.MOCK_PUBLIC_API_MODE ?? "normal";

const news = {
  id: "firestore-news-id", slug: "news-canonical", title: "ข่าวทดสอบ Server Rendering ของ Agent2Day",
  seoTitle: "ข่าวทดสอบ Server Rendering", summary: "ข่าวตัวอย่างสำหรับยืนยันเนื้อหาฉบับเต็มและ SEO จากฝั่งเซิร์ฟเวอร์",
  metaDescription: "ตรวจสอบ News route แบบ server-rendered ของ Agent2Day",
  content: "# ตัวอักษรนี้ต้องเป็นข้อความธรรมดา\n\n**ไม่ใช่ตัวหนา** และ <script>ไม่ทำงาน\n\nFINAL-NEWS-CONTENT-MARKER",
  contentType: "news", contentFormat: "plain", authorName: "Agent2Day Editorial Team",
  imageUrl: "/logo.png", audioUrl: null, sourceUrl: "https://example.com/news-source", sourceTitle: "Example News Source",
  publishedAt: "2026-07-17T12:00:00.000Z", updatedAt: "2026-07-17T13:00:00.000Z", estimatedReadMinutes: 3,
  categoryId: "ai-news", categoryName: "ข่าว AI", categorySlug: "ai-news", tags: [{ name: "Next.js", slug: "nextjs" }],
  status: "published", processingStatus: "must-not-cross-public-boundary", longFormDraft: { content: "must-not-cross-public-boundary" },
};

const additionalNews = [
  { ...news, id: "news-two", slug: "ai-model-update", title: "โมเดล AI รุ่นใหม่เปลี่ยนวิธีทำงานอย่างไร", seoTitle: null, summary: "สรุปความสามารถใหม่ พร้อมบริบทที่คนทำงานและผู้ใช้ทั่วไปควรรู้", imageUrl: null, sourceUrl: null, sourceTitle: null, publishedAt: "2026-07-17T10:00:00.000Z" },
  { ...news, id: "news-three", slug: "thai-ai-policy", title: "จับตานโยบาย AI และผลกระทบต่อประเทศไทย", seoTitle: null, summary: "ทำความเข้าใจทิศทางกำกับดูแลเทคโนโลยีและประเด็นสำคัญสำหรับสังคมไทย", imageUrl: "javascript:alert(1)", sourceUrl: null, sourceTitle: null, publishedAt: "2026-07-17T08:00:00.000Z" },
  { ...news, id: "news-four", slug: "secure-ai-tools", title: "เลือกใช้เครื่องมือ AI อย่างปลอดภัยในชีวิตประจำวัน", seoTitle: null, summary: "แนวทางตรวจสอบข้อมูล ความเป็นส่วนตัว และข้อจำกัดก่อนนำ AI มาใช้งาน", imageUrl: "/logo.png", sourceUrl: null, sourceTitle: null, publishedAt: "2026-07-16T18:00:00.000Z" },
];

const deepDive = {
  id: "firestore-deep-id", slug: "deep-dive-canonical", title: "เจาะลึกสถาปัตยกรรมเว็บข่าวยุค AI",
  seoTitle: "เจาะลึกเว็บข่าวยุค AI", summary: "บทวิเคราะห์ตัวอย่างที่มีหัวข้อ รายการ ลิงก์ รูปภาพ และเนื้อหาช่วงท้ายครบถ้วน",
  metaDescription: "บทวิเคราะห์เชิงลึกสำหรับตรวจสอบ Deep Dive route",
  content: [
    "## บริบทสำคัญ",
    "เนื้อหานี้มี **ประเด็นสำคัญ** และ `server-rendered` พร้อม [ลิงก์ภายใน](/deep-dive)",
    "- รายการข้อแรก\n- รายการข้อสองพร้อม [แหล่งภายนอก](https://example.com/reference)",
    "![แผนภาพประกอบ](/logo.png)",
    "### สิ่งที่ควรติดตาม",
    "<script>alert('never')</script> ต้องแสดงเป็นข้อความ ไม่ใช่โค้ดที่ทำงาน",
    "FINAL-DEEP-DIVE-CONTENT-MARKER",
  ].join("\n\n"),
  contentType: "deep_dive", contentFormat: "markdown", authorName: "Jane Reporter",
  imageUrl: "/logo.png", audioUrl: "/fixture-audio.mp3", sourceUrl: "https://example.com/deep-source", sourceTitle: "Example Research Source",
  publishedAt: "2026-07-16T08:00:00.000Z", updatedAt: "2026-07-17T08:00:00.000Z", estimatedReadMinutes: 8,
  categoryId: "analysis", categoryName: "บทวิเคราะห์", categorySlug: "analysis",
  tags: [{ name: "Architecture", slug: "architecture" }, { name: "AI", slug: "ai" }], status: "published",
};

const secondDeepDive = {
  ...deepDive, id: "deep-two", slug: "ai-in-thai-workplace", title: "AI ในที่ทำงานไทย: โอกาส ข้อจำกัด และทักษะที่ต้องมี",
  seoTitle: null, summary: "วิเคราะห์การนำ AI มาใช้ในองค์กรอย่างรอบด้าน โดยแยกประโยชน์จริงออกจากกระแส",
  imageUrl: null, audioUrl: null, sourceUrl: null, sourceTitle: null, publishedAt: "2026-07-15T08:00:00.000Z",
};

const allNews = [news, ...additionalNews];
const allDeepDives = [deepDive, secondDeepDive];
const identities = new Map([
  ...allNews.flatMap((article) => [[article.slug, article], [article.id, article]]),
  ...allDeepDives.flatMap((article) => [[article.slug, article], [article.id, article]]),
  ["news-old-alias", news], ["deep-old-alias", deepDive],
]);

function serviceUnavailable(response) {
  response.statusCode = 503;
  response.end(JSON.stringify({ error: "fixture unavailable" }));
}

createServer((request, response) => {
  response.setHeader("content-type", "application/json; charset=utf-8");
  const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
  if (url.pathname === "/api/articles" && url.searchParams.get("contentType") === "deep_dive") {
    if (mode === "partial") return serviceUnavailable(response);
    response.end(JSON.stringify({ articles: allDeepDives, total: allDeepDives.length, page: 1, limit: Number(url.searchParams.get("limit") ?? 12) })); return;
  }
  if (url.pathname === "/api/articles" && url.searchParams.get("contentType") === "news") {
    if (mode === "critical") return serviceUnavailable(response);
    response.end(JSON.stringify({ articles: allNews, total: allNews.length, page: 1, limit: Number(url.searchParams.get("limit") ?? 9) })); return;
  }
  if (url.pathname === "/api/articles/unavailable-api") return serviceUnavailable(response);
  if (url.pathname.startsWith("/api/articles/")) {
    const identifier = decodeURIComponent(url.pathname.slice("/api/articles/".length));
    const article = identities.get(identifier);
    if (article) { response.end(JSON.stringify(article)); return; }
  }
  if (url.pathname === "/api/categories") {
    if (mode === "partial") return serviceUnavailable(response);
    response.end(JSON.stringify([
      { id: "ai-news", name: "ข่าว AI", slug: "ai-news", description: "", articleCount: 4 },
      { id: "analysis", name: "บทวิเคราะห์", slug: "analysis", description: "", articleCount: 2 },
      { id: "empty", name: "หมวดว่าง", slug: "empty", description: "", articleCount: 0 },
    ])); return;
  }
  response.statusCode = 404; response.end(JSON.stringify({ error: "Not found" }));
}).listen(port, host, () => console.log(`Fixture public API (${mode}) listening on ${host}:${port}`));
