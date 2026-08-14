export const CANONICAL_PRODUCTION_ORIGIN = "https://agent2day.thaiagentstudio.com";
export const SITE_NAME = "Agent2Day";
export const EDITORIAL_AUTHOR_NAME = "Agent2Day Editorial Team";

export type ArticleContentType = "news" | "deep_dive";
export type ArticleContentFormat = "plain" | "markdown";

export interface PresentableArticle {
  id?: unknown;
  slug?: unknown;
  title?: unknown;
  seoTitle?: unknown;
  summary?: unknown;
  metaDescription?: unknown;
  content?: unknown;
  contentType?: unknown;
  contentFormat?: unknown;
  authorName?: unknown;
  publishedAt?: unknown;
  updatedAt?: unknown;
  status?: unknown;
  tags?: unknown;
}

export type InlineNode =
  | { type: "text"; text: string }
  | { type: "strong"; text: string }
  | { type: "code"; text: string }
  | { type: "link"; text: string; url: string }
  | { type: "image"; alt: string; url: string };

export type ArticleBlock =
  | { type: "heading"; level: 2 | 3 | 4; text: string }
  | { type: "paragraph"; text: string }
  | { type: "blockquote"; text: string }
  | { type: "unordered-list"; items: string[] }
  | { type: "ordered-list"; items: string[] }
  | { type: "image"; alt: string; url: string }
  | { type: "rule" };

function trimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function getArticleContentType(article: PresentableArticle): ArticleContentType {
  return article.contentType === "deep_dive" ? "deep_dive" : "news";
}

export function getArticleContentFormat(article: PresentableArticle): ArticleContentFormat {
  if (article.contentFormat === "markdown") return "markdown";
  return getArticleContentType(article) === "deep_dive" ? "markdown" : "plain";
}

export function toIsoDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;

  try {
    let date: Date;
    if (value instanceof Date) {
      date = value;
    } else if (typeof value === "object" && value !== null && "toDate" in value && typeof value.toDate === "function") {
      const converted = value.toDate();
      if (!(converted instanceof Date)) return null;
      date = converted;
    } else if (typeof value === "object" && value !== null && "seconds" in value && typeof value.seconds === "number") {
      date = new Date(value.seconds * 1000);
    } else if (typeof value === "object" && value !== null && "_seconds" in value && typeof value._seconds === "number") {
      date = new Date(value._seconds * 1000);
    } else {
      date = new Date(String(value));
    }

    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  } catch {
    return null;
  }
}

export function isPubliclyPublished(article: PresentableArticle, now: Date = new Date()): boolean {
  if (article.status !== "published") return false;
  const publishedAt = toIsoDate(article.publishedAt);
  // Some legacy published records predate reliable publication timestamps. Keep
  // those public, while treating a valid future timestamp as scheduled content.
  return !publishedAt || new Date(publishedAt).getTime() <= now.getTime();
}

export function isPermanentlyRemoved(article: PresentableArticle): boolean {
  return article.status === "deleted";
}

export function getCanonicalSlug(article: PresentableArticle): string | null {
  const slug = trimmedString(article.slug);
  if (!slug || slug === "." || slug === ".." || slug.length > 300) return null;
  if (/[\s/\\?#\u0000-\u001f\u007f]/u.test(slug)) return null;
  return slug;
}

export function getCanonicalArticlePath(article: PresentableArticle): string | null {
  const slug = getCanonicalSlug(article);
  if (!slug) return null;
  const route = getArticleContentType(article) === "deep_dive" ? "deep-dive" : "article";
  try {
    return `/${route}/${encodeURIComponent(slug)}`;
  } catch {
    return null;
  }
}

export function normalizeSiteOrigin(value: unknown, fallback = CANONICAL_PRODUCTION_ORIGIN): string {
  const candidate = trimmedString(value);
  if (candidate) {
    try {
      const url = new URL(candidate);
      const hasOriginOnlyPath = url.pathname === "/" || url.pathname === "";
      if (
        (url.protocol === "http:" || url.protocol === "https:") &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash &&
        hasOriginOnlyPath
      ) {
        return url.origin;
      }
    } catch {
      // Fall through to the explicitly supplied safe origin.
    }
  }

  const fallbackUrl = new URL(fallback);
  return fallbackUrl.origin;
}

export function resolveCanonicalSiteOrigin(options: {
  nodeEnv?: string;
  appUrl?: unknown;
  developmentOrigin?: string;
} = {}): string {
  if (options.nodeEnv === "production") {
    // Production and preview builds must never self-canonicalize to their request host.
    return CANONICAL_PRODUCTION_ORIGIN;
  }

  return normalizeSiteOrigin(options.appUrl, options.developmentOrigin ?? "http://localhost:3000");
}

export function toAbsoluteHttpUrl(siteOrigin: string, value: unknown): string | null {
  const raw = trimmedString(value);
  if (!raw) return null;

  try {
    const url = new URL(raw, siteOrigin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function safeContentUrl(
  value: unknown,
  options: { baseOrigin?: string; absolutizeRelative?: boolean } = {},
): string | null {
  const raw = trimmedString(value);
  if (!raw) return null;

  if (raw.startsWith("#")) return raw;
  if (raw.startsWith("/") && !raw.startsWith("//")) {
    if (!options.absolutizeRelative) return raw;
    return toAbsoluteHttpUrl(options.baseOrigin ?? CANONICAL_PRODUCTION_ORIGIN, raw);
  }

  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function getArticleTags(article: PresentableArticle): string[] {
  if (!Array.isArray(article.tags)) return [];

  const tags = article.tags
    .map((tag) => {
      if (typeof tag === "string") return trimmedString(tag);
      if (!tag || typeof tag !== "object") return "";
      const record = tag as { name?: unknown; slug?: unknown };
      return trimmedString(record.name) || trimmedString(record.slug);
    })
    .filter(Boolean);

  return Array.from(new Set(tags));
}

export function selectArticlePresentation(article: PresentableArticle) {
  const contentType = getArticleContentType(article);
  const visibleTitle = trimmedString(article.title) || SITE_NAME;
  const visibleSummary = trimmedString(article.summary);
  const seoTitle = trimmedString(article.seoTitle);
  const metadataTitle = seoTitle || visibleTitle;
  const metadataDescription =
    trimmedString(article.metaDescription) ||
    visibleSummary ||
    (contentType === "deep_dive"
      ? "บทความเชิงลึกด้าน AI และเทคโนโลยีจาก Agent2Day"
      : "ข่าวสาร AI และเทคโนโลยีจาก Agent2Day");
  const authorName = trimmedString(article.authorName) || EDITORIAL_AUTHOR_NAME;
  const publishedAt = toIsoDate(article.publishedAt);
  const modifiedAt = toIsoDate(article.updatedAt) ?? publishedAt;

  return {
    contentType,
    contentFormat: getArticleContentFormat(article),
    visibleTitle,
    visibleSummary,
    metadataTitle,
    metadataDescription,
    alternativeHeadline: seoTitle && seoTitle !== visibleTitle ? seoTitle : null,
    authorName,
    publishedAt,
    modifiedAt,
    tags: getArticleTags(article),
    canonicalPath: getCanonicalArticlePath(article),
  };
}

interface ParsedMarkdownLink {
  text: string;
  url: string;
  end: number;
}

function parseMarkdownLinkAt(value: string, start: number): ParsedMarkdownLink | null {
  if (value[start] !== "[") return null;

  let labelEnd = -1;
  for (let index = start + 1; index < value.length; index += 1) {
    if (value[index] === "\\") {
      index += 1;
      continue;
    }
    if (value[index] === "]") {
      labelEnd = index;
      break;
    }
  }
  if (labelEnd < 0 || value[labelEnd + 1] !== "(") return null;

  const destinationStart = labelEnd + 2;
  let depth = 1;
  for (let index = destinationStart; index < value.length; index += 1) {
    if (value[index] === "\\") {
      index += 1;
      continue;
    }
    if (value[index] === "(") depth += 1;
    if (value[index] === ")") {
      depth -= 1;
      if (depth === 0) {
        return {
          text: value.slice(start + 1, labelEnd),
          url: value.slice(destinationStart, index).trim(),
          end: index + 1,
        };
      }
    }
  }

  return null;
}

function parseStandaloneMarkdownImage(line: string): { alt: string; url: string } | null {
  if (!line.startsWith("![")) return null;
  const parsed = parseMarkdownLinkAt(line, 1);
  if (!parsed || parsed.end !== line.length) return null;
  return { alt: parsed.text.trim(), url: parsed.url };
}

function isMarkdownBlockStart(line: string): boolean {
  return (
    /^#{1,4}\s+/.test(line) ||
    /^>\s?/.test(line) ||
    /^[-*+]\s+/.test(line) ||
    /^\d+[.)]\s+/.test(line) ||
    Boolean(parseStandaloneMarkdownImage(line)) ||
    /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)
  );
}

export function parseMarkdownBlocks(content: unknown): ArticleBlock[] {
  const lines = String(content ?? "").replace(/\r/g, "").split("\n");
  const blocks: ArticleBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) {
      index += 1;
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const requestedLevel = heading[1].length;
      blocks.push({
        type: "heading",
        level: requestedLevel <= 2 ? 2 : requestedLevel === 3 ? 3 : 4,
        text: heading[2].trim(),
      });
      index += 1;
      continue;
    }

    const image = parseStandaloneMarkdownImage(line);
    if (image) {
      blocks.push({ type: "image", alt: image.alt, url: image.url });
      index += 1;
      continue;
    }

    if (/^ {0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ type: "rule" });
      index += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^\s*>\s?/, "").trim());
        index += 1;
      }
      blocks.push({ type: "blockquote", text: quoteLines.join("\n") });
      continue;
    }

    if (/^[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*+]\s+/, "").trim());
        index += 1;
      }
      blocks.push({ type: "unordered-list", items });
      continue;
    }

    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+[.)]\s+/, "").trim());
        index += 1;
      }
      blocks.push({ type: "ordered-list", items });
      continue;
    }

    const paragraphLines = [line];
    index += 1;
    while (index < lines.length) {
      const nextLine = lines[index].trim();
      if (!nextLine || isMarkdownBlockStart(nextLine)) break;
      paragraphLines.push(nextLine);
      index += 1;
    }
    blocks.push({ type: "paragraph", text: paragraphLines.join(" ") });
  }

  return blocks;
}

export function parsePlainTextBlocks(content: unknown): ArticleBlock[] {
  return String(content ?? "")
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((text) => ({ type: "paragraph", text }) as const);
}

export function parseArticleBlocks(content: unknown, format: ArticleContentFormat): ArticleBlock[] {
  return format === "markdown" ? parseMarkdownBlocks(content) : parsePlainTextBlocks(content);
}

export function parseInlineNodes(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let plainText = "";
  let index = 0;

  const flushText = () => {
    if (!plainText) return;
    nodes.push({ type: "text", text: plainText });
    plainText = "";
  };

  while (index < text.length) {
    if (text.startsWith("**", index)) {
      const end = text.indexOf("**", index + 2);
      if (end > index + 2) {
        flushText();
        nodes.push({ type: "strong", text: text.slice(index + 2, end) });
        index = end + 2;
        continue;
      }
    }

    if (text[index] === "`") {
      const end = text.indexOf("`", index + 1);
      if (end > index + 1) {
        flushText();
        nodes.push({ type: "code", text: text.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
    }

    if (text[index] === "!") {
      const image = parseMarkdownLinkAt(text, index + 1);
      if (image) {
        flushText();
        nodes.push({ type: "image", alt: image.text, url: image.url });
        index = image.end;
        continue;
      }
    }

    const link = parseMarkdownLinkAt(text, index);
    if (link) {
      flushText();
      nodes.push({ type: "link", text: link.text, url: link.url });
      index = link.end;
      continue;
    }

    plainText += text[index];
    index += 1;
  }

  flushText();
  return nodes;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderInlineHtml(
  text: string,
  siteOrigin: string,
  format: ArticleContentFormat,
): string {
  if (format === "plain") return escapeHtml(text).replace(/\n/g, "<br />");

  return parseInlineNodes(text)
    .map((node) => {
      if (node.type === "strong") return `<strong>${escapeHtml(node.text)}</strong>`;
      if (node.type === "code") return `<code>${escapeHtml(node.text)}</code>`;
      if (node.type === "link") {
        const href = safeContentUrl(node.url, { baseOrigin: siteOrigin, absolutizeRelative: true });
        if (!href) return escapeHtml(node.text);
        const isExternal = new URL(href, siteOrigin).origin !== new URL(siteOrigin).origin;
        const relationship = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
        return `<a href="${escapeHtml(href)}"${relationship}>${escapeHtml(node.text)}</a>`;
      }
      if (node.type === "image") {
        const src = safeContentUrl(node.url, { baseOrigin: siteOrigin, absolutizeRelative: true });
        if (!src) return "";
        return `<img src="${escapeHtml(src)}" alt="${escapeHtml(node.alt)}" loading="lazy" decoding="async" />`;
      }
      return escapeHtml(node.text);
    })
    .join("")
    .replace(/\n/g, "<br />");
}

export function renderArticleBlocksToHtml(
  blocks: ArticleBlock[],
  siteOrigin: string,
  format: ArticleContentFormat = "markdown",
): string {
  return blocks
    .map((block) => {
      if (block.type === "heading") {
        return `<h${block.level}>${renderInlineHtml(block.text, siteOrigin, format)}</h${block.level}>`;
      }
      if (block.type === "paragraph") return `<p>${renderInlineHtml(block.text, siteOrigin, format)}</p>`;
      if (block.type === "blockquote") return `<blockquote>${renderInlineHtml(block.text, siteOrigin, format)}</blockquote>`;
      if (block.type === "unordered-list" || block.type === "ordered-list") {
        const tag = block.type === "ordered-list" ? "ol" : "ul";
        const items = block.items.map((item) => `<li>${renderInlineHtml(item, siteOrigin, format)}</li>`).join("");
        return `<${tag}>${items}</${tag}>`;
      }
      if (block.type === "image") {
        const src = safeContentUrl(block.url, { baseOrigin: siteOrigin, absolutizeRelative: true });
        if (!src) return "";
        const caption = block.alt ? `<figcaption>${escapeHtml(block.alt)}</figcaption>` : "";
        return `<figure><img src="${escapeHtml(src)}" alt="${escapeHtml(block.alt)}" loading="lazy" decoding="async" />${caption}</figure>`;
      }
      return "<hr />";
    })
    .filter(Boolean)
    .join("\n");
}
