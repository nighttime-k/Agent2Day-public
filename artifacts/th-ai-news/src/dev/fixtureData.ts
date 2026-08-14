/**
 * Deterministic dev-only fixture data for Agent2Day Homepage.
 *
 * Activated via VITE_FIXTURE_MODE=true — never shipped to production.
 * Covers: lead, secondary, feed articles, categories, affiliates, ads,
 * and edge cases (no image, no source, long text, empty viewCount).
 */

import type { Article, Category, AffiliateItem, AdItem } from "@workspace/api-client-react";

// ── Helpers ──────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
const now = new Date("2026-07-10T12:00:00+07:00");
function daysAgo(n: number): string {
  return new Date(now.getTime() - n * DAY_MS).toISOString();
}

// ── Articles ─────────────────────────────────────────────────────────

export const FIXTURE_ARTICLES: Article[] = [
  // 1 — Lead article (full data)
  {
    id: "fix-lead-001",
    title: "OpenAI เปิดตัว GPT-5 พร้อมความสามารถด้าน Reasoning ที่ก้าวกระโดด",
    slug: "openai-gpt5-reasoning-breakthrough",
    summary:
      "OpenAI ประกาศเปิดตัว GPT-5 อย่างเป็นทางการ โดยเน้นความสามารถในการให้เหตุผลเชิงลึก (deep reasoning) ที่เหนือกว่ารุ่นก่อนหน้าอย่างมาก พร้อมรองรับ multimodal input ทั้งข้อความ ภาพ เสียง และวิดีโอ ในโมเดลเดียว",
    content: [
      "OpenAI ระบุว่า GPT-5 ถูกออกแบบให้วิเคราะห์โจทย์ที่มีหลายเงื่อนไขและรักษาบริบทระหว่างขั้นตอนได้แม่นยำขึ้น โดยระบบจะเลือกใช้ระดับการประมวลผลให้เหมาะกับความซับซ้อนของคำถามโดยอัตโนมัติ",
      "การปรับปรุงครั้งนี้ครอบคลุมทั้งงานเขียนโค้ด การสรุปเอกสาร และการวิเคราะห์ข้อมูล ผู้ใช้จึงไม่ต้องสลับโมเดลบ่อยเหมือนรุ่นก่อนหน้า ขณะเดียวกันระบบยังแสดงแหล่งอ้างอิงเมื่อคำตอบอาศัยข้อมูลจากภายนอก",
      "สำหรับนักพัฒนา โมเดลใหม่รองรับการเรียกเครื่องมือหลายรายการต่อเนื่องและติดตามผลลัพธ์จากแต่ละขั้นได้ดีขึ้น ช่วยลดโค้ดประสานงานที่แอปพลิเคชันต้องเขียนเอง",
      "OpenAI ยังเพิ่มการประเมินด้านความปลอดภัยสำหรับคำขอที่มีความเสี่ยงสูง พร้อมกลไกปฏิเสธที่อธิบายเหตุผลได้ชัดเจนกว่าเดิม โดยมุ่งลดทั้งการปฏิเสธเกินจำเป็นและการตอบข้อมูลที่ไม่เหมาะสม",
      "ในระยะแรก GPT-5 จะทยอยเปิดให้ผู้ใช้แต่ละกลุ่มตามแผนบริการ ส่วนความสามารถบางอย่างอาจมีข้อจำกัดด้านจำนวนครั้งหรือความเร็วตามทรัพยากรที่ใช้งาน",
      "ทีม Agent2Day แนะนำให้องค์กรทดสอบกับชุดงานจริงของตนเองก่อนนำไปใช้ในกระบวนการสำคัญ และควรกำหนดผู้รับผิดชอบตรวจสอบผลลัพธ์ในงานที่มีผลต่อบุคคลหรือการตัดสินใจทางธุรกิจ",
    ].join("\n\n"),
    imageUrl: "https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&w=1280&q=80",
    categoryId: "cat-ai-research",
    categoryName: "AI Research",
    categorySlug: "ai-research",
    tags: [
      { name: "GPT-5", slug: "gpt-5" },
      { name: "OpenAI", slug: "openai" },
      { name: "Reasoning", slug: "reasoning" },
    ],
    status: "published",
    sourceUrl: "https://openai.com/blog/gpt-5",
    sourceTitle: "OpenAI Blog",
    viewCount: 12450,
    publishedAt: daysAgo(0),
    createdAt: daysAgo(0),
  },
  // 2 — Secondary article (full data)
  {
    id: "fix-sec-001",
    title: "Google DeepMind เผยแพร่ Gemini 3.0 รองรับ Agent ที่ทำงานได้ซับซ้อนขึ้น",
    slug: "google-deepmind-gemini-3-agents",
    summary:
      "Google DeepMind เปิดตัว Gemini 3.0 เวอร์ชันใหม่ที่ออกแบบมาเพื่อ agentic workflows โดยเฉพาะ สามารถวางแผน ตัดสินใจ และดำเนินการแบบหลายขั้นตอนได้อย่างอิสระ",
    content: "",
    imageUrl: "https://images.unsplash.com/photo-1620712943543-bcc4688e7485?auto=format&fit=crop&w=640&q=80",
    categoryId: "cat-ai-research",
    categoryName: "AI Research",
    categorySlug: "ai-research",
    tags: [
      { name: "Gemini", slug: "gemini" },
      { name: "Google", slug: "google" },
      { name: "AI Agents", slug: "ai-agents" },
    ],
    status: "published",
    sourceUrl: "https://deepmind.google/technologies/gemini/",
    sourceTitle: "Google DeepMind",
    viewCount: 8230,
    publishedAt: daysAgo(0),
    createdAt: daysAgo(0),
  },
  // 3 — Secondary article (NO image — tests fallback)
  {
    id: "fix-sec-002",
    title: "สหภาพยุโรปบังคับใช้กฎหมาย AI Act เฟสแรก กระทบ 40+ บริษัทเทคโนโลยีขนาดใหญ่",
    slug: "eu-ai-act-phase-1-enforcement",
    summary:
      "EU AI Act เริ่มบังคับใช้อย่างเป็นทางการ โดยเฟสแรกกำหนดให้บริษัทที่พัฒนา general-purpose AI ต้องปฏิบัติตามข้อกำหนดด้านความโปร่งใสและความปลอดภัยภายใน 6 เดือน",
    content: "",
    imageUrl: null,
    categoryId: "cat-regulation",
    categoryName: "กฎระเบียบ AI",
    categorySlug: "regulation",
    tags: [
      { name: "AI Regulation", slug: "regulation" },
      { name: "EU AI Act", slug: "eu-ai-act" },
    ],
    status: "published",
    sourceUrl: "https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai",
    sourceTitle: "European Commission",
    viewCount: 4120,
    publishedAt: daysAgo(1),
    createdAt: daysAgo(1),
  },
  // 4-7 — Feed articles
  {
    id: "fix-feed-001",
    title: "Anthropic ระดมทุนรอบ Series D มูลค่า 2 พันล้านดอลลาร์ ขึ้นแท่น AI Unicorn อันดับ 3 ของโลก",
    slug: "anthropic-series-d-funding",
    summary:
      "Anthropic ปิดดีลระดมทุนรอบ Series D สำเร็จ โดยมีนักลงทุนรายใหญ่อย่าง Google, Spark Capital และ Salesforce Ventures ร่วมลงทุน ทำให้มูลค่าบริษัทพุ่งเกิน 60 พันล้านดอลลาร์",
    content: "",
    imageUrl: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=640&q=80",
    categoryId: "cat-business",
    categoryName: "ธุรกิจ AI",
    categorySlug: "business",
    tags: [
      { name: "Anthropic", slug: "anthropic" },
      { name: "Funding", slug: "funding" },
      { name: "AI Agents", slug: "ai-agents" },
    ],
    status: "published",
    sourceUrl: "https://www.anthropic.com",
    sourceTitle: "Anthropic",
    viewCount: 3540,
    publishedAt: daysAgo(1),
    createdAt: daysAgo(1),
  },
  {
    id: "fix-feed-002",
    title: "NVIDIA เปิดตัวชิป Blackwell Ultra สำหรับ AI Training ที่เร็วกว่า H100 ถึง 4 เท่า",
    slug: "nvidia-blackwell-ultra-chip",
    summary:
      "NVIDIA เปิดตัว Blackwell Ultra GPU รุ่นใหม่ที่ออกแบบมาสำหรับ AI Training โดยเฉพาะ ให้ประสิทธิภาพสูงกว่า H100 ถึง 4 เท่าในงาน large language model training",
    content: "",
    imageUrl: "https://images.unsplash.com/photo-1591238372338-22d30c883a86?auto=format&fit=crop&w=640&q=80",
    categoryId: "cat-hardware",
    categoryName: "Hardware",
    categorySlug: "hardware",
    tags: [
      { name: "NVIDIA", slug: "nvidia" },
      { name: "AI Hardware", slug: "ai-hardware" },
    ],
    status: "published",
    sourceUrl: "https://nvidianews.nvidia.com",
    sourceTitle: "NVIDIA Newsroom",
    viewCount: 6780,
    publishedAt: daysAgo(2),
    createdAt: daysAgo(2),
  },
  {
    id: "fix-feed-003",
    title:
      "ธนาคารแห่งประเทศไทยออกแนวปฏิบัติการใช้ AI ในภาคการเงิน: ต้องอธิบายได้ ตรวจสอบได้ และมีมนุษย์กำกับดูแล — แนวทางนี้มีผลบังคับใช้ทันทีสำหรับธนาคารพาณิชย์ทุกแห่งและสถาบันการเงินเฉพาะกิจ",
    slug: "bot-ai-guidelines-finance",
    summary:
      "ธปท. ประกาศแนวปฏิบัติใหม่สำหรับการใช้ AI ในภาคการเงินไทย เน้น 3 หลักการ: Explainability, Auditability และ Human Oversight",
    content: "",
    imageUrl: null,
    categoryId: "cat-regulation",
    categoryName: "กฎระเบียบ AI",
    categorySlug: "regulation",
    tags: [
      { name: "FinTech", slug: "fintech" },
      { name: "AI Regulation", slug: "regulation" },
      { name: "ธปท.", slug: "bot" },
    ],
    status: "published",
    // NO sourceUrl — tests source-less fallback
    sourceTitle: "ธนาคารแห่งประเทศไทย",
    viewCount: 2890,
    publishedAt: daysAgo(2),
    createdAt: daysAgo(2),
  },
  {
    id: "fix-feed-004",
    title: "Meta เปิด Llama 4 เป็น Open Source พร้อม Mixture-of-Experts Architecture",
    slug: "meta-llama-4-open-source",
    summary:
      "Meta ปล่อย Llama 4 แบบ open-weight ให้นักพัฒนาทั่วโลกนำไปใช้งานได้ฟรี โดยใช้ Mixture-of-Experts architecture ที่ช่วยลดต้นทุนการ inference ลงกว่า 60%",
    content: "",
    imageUrl: "https://images.unsplash.com/photo-1633356122102-3fe601e05bd2?auto=format&fit=crop&w=640&q=80",
    categoryId: "cat-ai-research",
    categoryName: "AI Research",
    categorySlug: "ai-research",
    tags: [
      { name: "Meta", slug: "meta" },
      { name: "Open Source", slug: "open-source" },
      { name: "LLM", slug: "llm" },
    ],
    status: "published",
    sourceUrl: "https://ai.meta.com/llama/",
    sourceTitle: "Meta AI",
    viewCount: 5430,
    publishedAt: daysAgo(3),
    createdAt: daysAgo(3),
  },
  {
    id: "fix-feed-005",
    title: "Microsoft Copilot ใน Office 365 เพิ่มฟีเจอร์สร้าง Presentation จาก Prompt เดียว",
    slug: "microsoft-copilot-office-presentation",
    summary:
      "Microsoft อัปเดต Copilot ใน PowerPoint ให้สามารถสร้าง presentation ได้จาก prompt เดียว พร้อมดึงข้อมูลจาก Word, Excel และ OneNote ในองค์กรมาประกอบอัตโนมัติ",
    content: "",
    imageUrl: "https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=640&q=80",
    categoryId: "cat-tools",
    categoryName: "เครื่องมือ AI",
    categorySlug: "tools",
    tags: [
      { name: "Microsoft", slug: "microsoft" },
      { name: "AI Tools", slug: "ai-tools" },
      { name: "Productivity", slug: "productivity" },
    ],
    status: "published",
    sourceUrl: "https://blogs.microsoft.com/ai/",
    sourceTitle: "Microsoft AI Blog",
    viewCount: 1890,
    publishedAt: daysAgo(3),
    createdAt: daysAgo(3),
  },
  // 8 — Article with no source at all
  {
    id: "fix-feed-006",
    title: "รวม 10 เครื่องมือ AI สำหรับนักพัฒนาไทยที่น่าจับตาในปี 2026",
    slug: "top-10-ai-tools-thai-developers-2026",
    summary:
      "รวบรวมเครื่องมือ AI ที่น่าสนใจสำหรับนักพัฒนาไทยในปี 2026 ตั้งแต่ code assistant, testing tools ไปจนถึง deployment automation",
    content: "",
    imageUrl: "https://images.unsplash.com/photo-1555949963-ff9fe0c870eb?auto=format&fit=crop&w=640&q=80",
    categoryId: "cat-tools",
    categoryName: "เครื่องมือ AI",
    categorySlug: "tools",
    tags: [
      { name: "AI Tools", slug: "ai-tools" },
      { name: "Developer", slug: "developer" },
    ],
    status: "published",
    // Intentionally NO sourceUrl and NO sourceTitle
    viewCount: 0, // also tests zero viewCount
    publishedAt: daysAgo(4),
    createdAt: daysAgo(4),
  },
];

// ── Categories ───────────────────────────────────────────────────────

export const FIXTURE_CATEGORIES: Category[] = [
  { id: "cat-ai-research", name: "AI Research", slug: "ai-research", articleCount: 4 },
  { id: "cat-regulation", name: "กฎระเบียบ AI", slug: "regulation", articleCount: 2 },
  { id: "cat-business", name: "ธุรกิจ AI", slug: "business", articleCount: 1 },
  { id: "cat-hardware", name: "Hardware", slug: "hardware", articleCount: 1 },
  { id: "cat-tools", name: "เครื่องมือ AI", slug: "tools", articleCount: 2 },
];

// ── Affiliates ───────────────────────────────────────────────────────

export const FIXTURE_AFFILIATES: AffiliateItem[] = [
  {
    id: "aff-001",
    name: "ChatGPT Plus",
    url: "https://chat.openai.com",
    logoUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/04/ChatGPT_logo.svg/120px-ChatGPT_logo.svg.png",
    description: "สมัคร ChatGPT Plus เพื่อใช้งาน GPT-5 และฟีเจอร์ขั้นสูง",
    keywords: ["chatgpt", "openai", "gpt-5", "ai"],
    isActive: true,
    clickCount: 234,
  },
  {
    id: "aff-002",
    name: "Cursor Pro",
    url: "https://cursor.com",
    description: "IDE อัจฉริยะสำหรับนักพัฒนาที่ใช้ AI ช่วยเขียนโค้ด",
    keywords: ["coding", "developer", "ai-tools", "ide"],
    isActive: true,
    clickCount: 156,
  },
  {
    id: "aff-003",
    name: "Inactive Product",
    url: "https://example.com",
    description: "This should not appear",
    isActive: false,
    clickCount: 0,
  },
];

// ── Ads ──────────────────────────────────────────────────────────────
// Safe sponsored placements — NO third-party script, just label + CTA

export const FIXTURE_ADS: AdItem[] = [
  {
    id: "ad-fixture-header",
    name: "TechCorp AI Solutions",
    provider: "TechCorp",
    placement: "header",
    adType: "banner",
    priority: 10,
    // No adCode — triggers label-only fallback in AdSlotView
    isActive: true,
    impressionCount: 1200,
    clickCount: 45,
  },
  {
    id: "ad-fixture-sidebar",
    name: "CloudAI Platform",
    provider: "CloudAI",
    placement: "sidebar_top",
    adType: "banner",
    priority: 5,
    isActive: true,
    impressionCount: 800,
    clickCount: 22,
  },
  {
    id: "ad-fixture-left-rail",
    name: "AI Infrastructure Brief",
    provider: "ComputeCloud",
    placement: "left_rail",
    adType: "banner",
    priority: 8,
    isActive: true,
    impressionCount: 640,
    clickCount: 18,
  },
  {
    id: "ad-fixture-in-article",
    name: "Developer AI Toolkit",
    provider: "DevStack",
    placement: "in_article",
    adType: "banner",
    priority: 8,
    isActive: true,
    impressionCount: 980,
    clickCount: 31,
  },
];
