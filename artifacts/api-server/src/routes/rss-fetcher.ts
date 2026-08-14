import { Router, type IRouter } from "express";
import net from "node:net";
import { collection, db, deleteDoc, doc, getDocs, orderBy, query, setDoc, updateDoc } from "@workspace/db";
import {
  CreateRssPresetBody,
  DeleteRssPresetParams,
  FetchRssQueryParams,
  UpdateRssPresetBody,
  UpdateRssPresetParams,
} from "@workspace/api-zod";
import { requireAdmin } from "../lib/admin-auth";
import { logger } from "../lib/logger";

const router: IRouter = Router();
const MAX_FEED_BYTES = 2 * 1024 * 1024;

interface ParsedFeedArticle {
  title: string;
  link: string;
  publishedAt: string | null;
  content: string;
  sourceTitle?: string;
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_match, code) => String.fromCharCode(Number(code)))
    .trim();
}

function stripHtml(value: string): string {
  return decodeXml(value)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getTagValue(xml: string, tag: string): string {
  const escapedTag = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = xml.match(new RegExp(`<${escapedTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escapedTag}>`, "i"));
  return match ? decodeXml(match[1]) : "";
}

function getNamespacedTagValue(xml: string, tag: string): string {
  return getTagValue(xml, tag) || getTagValue(xml, `content:${tag}`) || getTagValue(xml, `dc:${tag}`);
}

function getAtomLink(entryXml: string): string {
  const linkTags = entryXml.match(/<link\b[^>]*>/gi) ?? [];
  for (const linkTag of linkTags) {
    const rel = linkTag.match(/\brel=["']([^"']+)["']/i)?.[1];
    const href = linkTag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (href && (!rel || rel === "alternate")) return decodeXml(href);
  }
  return "";
}

function toIsoDateOrNull(value: string): string | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : new Date(timestamp).toISOString();
}

function extractBlocks(xml: string, tag: "item" | "entry"): string[] {
  const matches = xml.match(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, "gi"));
  return matches ?? [];
}

function parseFeedXml(xml: string): ParsedFeedArticle[] {
  const sourceTitle = stripHtml(getTagValue(xml, "title"));
  const blocks = extractBlocks(xml, "item").length > 0 ? extractBlocks(xml, "item") : extractBlocks(xml, "entry");

  return blocks
    .map((block): ParsedFeedArticle => {
      const title = stripHtml(getTagValue(block, "title"));
      const rssLink = stripHtml(getTagValue(block, "link"));
      const atomLink = getAtomLink(block);
      const content =
        stripHtml(getNamespacedTagValue(block, "encoded")) ||
        stripHtml(getTagValue(block, "content")) ||
        stripHtml(getTagValue(block, "summary")) ||
        stripHtml(getTagValue(block, "description"));
      const dateValue =
        stripHtml(getTagValue(block, "pubDate")) ||
        stripHtml(getTagValue(block, "published")) ||
        stripHtml(getTagValue(block, "updated")) ||
        stripHtml(getNamespacedTagValue(block, "date"));

      return {
        title,
        link: atomLink || rssLink || stripHtml(getTagValue(block, "guid")),
        publishedAt: toIsoDateOrNull(dateValue),
        content,
        sourceTitle,
      };
    })
    .filter((article) => article.title && article.link)
    .slice(0, 50);
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (["localhost", "127.0.0.1", "::1"].includes(host)) return true;

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split(".").map(Number);
    return (
      parts[0] === 10 ||
      parts[0] === 127 ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168) ||
      (parts[0] === 169 && parts[1] === 254)
    );
  }

  if (ipVersion === 6) {
    return host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80");
  }

  return false;
}

function assertFetchableUrl(rawUrl: string): URL {
  const url = new URL(rawUrl);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Only HTTP and HTTPS RSS URLs are supported");
  }

  if (isBlockedHost(url.hostname)) {
    throw new Error("This RSS host is not allowed");
  }

  return url;
}

router.get("/rss-fetcher/presets", requireAdmin, async (_req, res): Promise<void> => {
  try {
    const snap = await getDocs(query(collection(db, "rss_presets"), orderBy("createdAt", "desc")));
    res.json(snap.docs.map((preset) => ({ id: preset.id, ...preset.data() })));
  } catch (err) {
    logger.error({ err }, "Failed to list RSS presets");
    res.status(500).json({ error: "Failed to list RSS presets" });
  }
});

router.post("/rss-fetcher/presets", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateRssPresetBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    assertFetchableUrl(parsed.data.url);
    const presetRef = doc(collection(db, "rss_presets"));
    const now = new Date().toISOString();
    const preset = {
      id: presetRef.id,
      name: parsed.data.name,
      url: parsed.data.url,
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(presetRef, preset);
    res.status(201).json(preset);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Invalid RSS preset" });
  }
});

router.patch("/rss-fetcher/presets/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = UpdateRssPresetParams.safeParse(req.params);
  const body = UpdateRssPresetBody.safeParse(req.body ?? {});
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error.message : params.error.message });
    return;
  }

  try {
    if (body.data.url) assertFetchableUrl(body.data.url);
    const updateData = {
      ...body.data,
      updatedAt: new Date().toISOString(),
    };
    await updateDoc(doc(db, "rss_presets", params.data.id), updateData);
    res.json({ id: params.data.id, ...updateData });
  } catch (err) {
    logger.error({ err, id: params.data.id }, "Failed to update RSS preset");
    res.status(400).json({ error: err instanceof Error ? err.message : "Failed to update RSS preset" });
  }
});

router.delete("/rss-fetcher/presets/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = DeleteRssPresetParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    await deleteDoc(doc(db, "rss_presets", params.data.id));
    res.sendStatus(204);
  } catch (err) {
    logger.error({ err, id: params.data.id }, "Failed to delete RSS preset");
    res.status(500).json({ error: "Failed to delete RSS preset" });
  }
});

router.get("/rss-fetcher", requireAdmin, async (req, res): Promise<void> => {
  const parsed = FetchRssQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let feedUrl: URL;
  try {
    feedUrl = assertFetchableUrl(parsed.data.url);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Invalid RSS URL" });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(feedUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Agent2Day-RSS-Fetcher/1.0",
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
      },
    });

    if (!response.ok) {
      res.status(502).json({ error: `RSS source returned ${response.status}` });
      return;
    }

    const contentLength = Number(response.headers.get("content-length") ?? 0);
    if (contentLength > MAX_FEED_BYTES) {
      res.status(413).json({ error: "RSS feed is too large" });
      return;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > MAX_FEED_BYTES) {
      res.status(413).json({ error: "RSS feed is too large" });
      return;
    }

    const xml = buffer.toString("utf8");
    const articles = parseFeedXml(xml);
    res.json({
      sourceUrl: feedUrl.toString(),
      fetchedAt: new Date().toISOString(),
      articles,
    });
  } catch (err) {
    logger.error({ err, url: feedUrl.toString() }, "Failed to fetch RSS feed");
    res.status(502).json({ error: "Failed to fetch RSS feed" });
  } finally {
    clearTimeout(timeout);
  }
});

export default router;
