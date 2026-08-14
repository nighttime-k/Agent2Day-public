import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ArticleContent } from "../src/components/article-content";

const render = (content: string, format: "plain" | "markdown") => renderToStaticMarkup(ArticleContent({ content, format }));

test("plain content keeps Markdown-like characters literal and escapes HTML", () => {
  const html = render("# literal **strong** <script>alert(1)</script>", "plain");
  assert.match(html, /# literal \*\*strong\*\*/); assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<h2|<strong|<script>/);
});

test("Markdown renders the safe semantic subset and rejects unsafe URLs and raw HTML", () => {
  const html = render(["## Heading", "Paragraph with **strong** and `code` and [safe](/deep-dive), [unsafe](javascript:alert(1)), and [credentials](https://user:pass@example.com).", "- one\n- two", "![safe image](/logo.png)", "![unsafe image](data:text/html,bad)", "![credential image](https://user:pass@example.com/image.png)", "<iframe src='bad'></iframe>"].join("\n\n"), "markdown");
  assert.match(html, /<h2><span>Heading<\/span><\/h2>/); assert.match(html, /<strong>strong<\/strong>/); assert.match(html, /<code>code<\/code>/);
  assert.match(html, /href="\/deep-dive"/); assert.doesNotMatch(html, /javascript:|data:text|user:pass|<iframe/);
  assert.match(html, /&lt;iframe src=&#x27;bad&#x27;&gt;/); assert.match(html, /<ul><li><span>one<\/span><\/li><li><span>two<\/span><\/li><\/ul>/); assert.match(html, /src="\/logo.png"/);
});

test("long article output includes content at the very end", () => {
  const html = render(`${"paragraph\n\n".repeat(2_000)}FINAL-LONG-ARTICLE-MARKER`, "plain");
  assert.match(html, /FINAL-LONG-ARTICLE-MARKER/); assert.match(html, /data-content-complete="true"/);
});
