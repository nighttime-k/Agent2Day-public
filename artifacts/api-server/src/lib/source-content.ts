import { lookup } from "node:dns/promises";
import net from "node:net";

const MAX_SOURCE_BYTES = 2 * 1024 * 1024;
const MAX_SOURCE_CHARACTERS = 45_000;
const MAX_REDIRECTS = 4;
const FETCH_TIMEOUT_MS = 15_000;

function isPrivateIp(address: string): boolean {
  const normalized = address.toLowerCase().replace(/^\[|\]$/g, "");
  const version = net.isIP(normalized);

  if (version === 4) {
    const parts = normalized.split(".").map(Number);
    return (
      parts[0] === 0 ||
      parts[0] === 10 ||
      parts[0] === 127 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168) ||
      parts[0] >= 224
    );
  }

  if (version === 6) {
    const mappedDecimal = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mappedDecimal) return isPrivateIp(mappedDecimal[1]);

    const mappedHex = normalized.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const high = Number.parseInt(mappedHex[1], 16);
      const low = Number.parseInt(mappedHex[2], 16);
      return isPrivateIp(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
    }

    return (
      normalized === "::" ||
      normalized === "::1" ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe8") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb") ||
      normalized.startsWith("ff")
    );
  }

  return true;
}

async function assertPublicSourceUrl(rawUrl: string): Promise<URL> {
  const url = new URL(rawUrl);
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error("แหล่งที่มาต้องใช้ HTTP หรือ HTTPS เท่านั้น");
  }

  if (url.username || url.password) {
    throw new Error("แหล่งที่มาที่มีข้อมูลเข้าสู่ระบบใน URL ไม่ได้รับอนุญาต");
  }

  if (url.port && !["80", "443"].includes(url.port)) {
    throw new Error("แหล่งที่มาต้องใช้พอร์ตมาตรฐาน 80 หรือ 443");
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "metadata.google.internal"
  ) {
    throw new Error("โฮสต์ของแหล่งที่มานี้ไม่ได้รับอนุญาต");
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error("ไม่สามารถดึงแหล่งที่มาจากเครือข่ายภายในได้");
    return url;
  }

  const addresses = await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateIp(address))) {
    throw new Error("โฮสต์ของแหล่งที่มาไม่ได้ชี้ไปยังเครือข่ายสาธารณะ");
  }

  return url;
}

function decodeHtmlEntities(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    apos: "'",
    gt: ">",
    hellip: "…",
    ldquo: "“",
    lsquo: "‘",
    lt: "<",
    mdash: "—",
    nbsp: " ",
    ndash: "–",
    quot: '"',
    rdquo: "”",
    rsquo: "’",
  };

  return value
    .replace(/&#x([0-9a-f]+);/gi, (_match, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => named[String(name).toLowerCase()] ?? match);
}

function normalizeExtractedText(value: string): string {
  return decodeHtmlEntities(value)
    .replace(/\r/g, "")
    .replace(/[\t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function findJsonLdArticleBody(html: string): string | null {
  const scripts = html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) ?? [];

  const findBody = (value: unknown): string | null => {
    if (!value || typeof value !== "object") return null;
    if (Array.isArray(value)) {
      for (const item of value) {
        const body = findBody(item);
        if (body) return body;
      }
      return null;
    }

    const record = value as Record<string, unknown>;
    if (typeof record.articleBody === "string" && record.articleBody.trim().length >= 200) {
      return normalizeExtractedText(record.articleBody);
    }

    for (const nested of Object.values(record)) {
      const body = findBody(nested);
      if (body) return body;
    }
    return null;
  };

  for (const script of scripts) {
    const rawJson = script.replace(/^<script\b[^>]*>/i, "").replace(/<\/script>$/i, "").trim();
    try {
      const body = findBody(JSON.parse(rawJson));
      if (body) return body;
    } catch {
      // Invalid third-party JSON-LD should not block the HTML fallback.
    }
  }

  return null;
}

function extractReadableText(html: string): string {
  const jsonLdBody = findJsonLdArticleBody(html);
  if (jsonLdBody) return jsonLdBody.slice(0, MAX_SOURCE_CHARACTERS);

  const articleMatch = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const content = articleMatch?.[1] ?? mainMatch?.[1] ?? html;
  const text = content
    .replace(/<!--([\s\S]*?)-->/g, " ")
    .replace(/<(script|style|noscript|svg|canvas|form|nav|footer|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/section|\/article|\/h[1-6]|\/li|\/blockquote|\/tr)>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ");

  return normalizeExtractedText(text).slice(0, MAX_SOURCE_CHARACTERS);
}

async function readLimitedBody(response: Response): Promise<string> {
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_SOURCE_BYTES) {
    throw new Error("แหล่งที่มามีขนาดใหญ่เกิน 2 MB");
  }

  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > MAX_SOURCE_BYTES) {
      await reader.cancel();
      throw new Error("แหล่งที่มามีขนาดใหญ่เกิน 2 MB");
    }
    chunks.push(value);
  }

  const body = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(body);
}

export interface SourceDocument {
  requestedUrl: string;
  finalUrl: string;
  text: string;
  characterCount: number;
}

export async function fetchSourceDocument(rawUrl: string): Promise<SourceDocument> {
  let currentUrl = await assertPublicSourceUrl(rawUrl);

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(currentUrl, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "text/html,application/xhtml+xml,text/plain,application/xml;q=0.8,*/*;q=0.1",
          "User-Agent": "Agent2Day-EditorialBot/1.0 (+https://agent2day.thaiagentstudio.com)",
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) throw new Error("แหล่งที่มา redirect โดยไม่มีปลายทาง");
        if (redirectCount === MAX_REDIRECTS) throw new Error("แหล่งที่มา redirect มากเกินไป");
        currentUrl = await assertPublicSourceUrl(new URL(location, currentUrl).toString());
        continue;
      }

      if (!response.ok) {
        throw new Error(`แหล่งที่มาตอบกลับ HTTP ${response.status}`);
      }

      const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
      if (contentType && !/(text\/|html|xhtml|xml|json)/.test(contentType)) {
        throw new Error("แหล่งที่มาไม่ได้เป็นเอกสารข้อความที่รองรับ");
      }

      const rawBody = await readLimitedBody(response);
      const text = contentType.includes("html") || /<html|<article|<main/i.test(rawBody)
        ? extractReadableText(rawBody)
        : normalizeExtractedText(rawBody).slice(0, MAX_SOURCE_CHARACTERS);

      if (text.length < 200) {
        throw new Error("ดึงข้อความจากแหล่งที่มาได้น้อยเกินไปสำหรับสร้างบทความยาว");
      }

      return {
        requestedUrl: rawUrl,
        finalUrl: currentUrl.toString(),
        text,
        characterCount: text.length,
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("แหล่งที่มาใช้เวลาตอบกลับนานเกิน 15 วินาที");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new Error("ไม่สามารถดึงแหล่งที่มาได้");
}
