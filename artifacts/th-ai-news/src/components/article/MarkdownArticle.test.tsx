import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MarkdownArticle } from "./MarkdownArticle";

test("React rendering preserves Markdown-like text literally for plain articles", () => {
  const html = renderToStaticMarkup(
    <MarkdownArticle
      format="plain"
      content={[
        "**value** [label](https://example.com) ![text](https://example.com/image.png)",
        "`inline code` <script>alert('unsafe')</script>",
      ].join("\n")}
    />,
  );

  assert.match(
    html,
    /\*\*value\*\* \[label\]\(https:\/\/example\.com\) !\[text\]\(https:\/\/example\.com\/image\.png\)/,
  );
  assert.match(html, /`inline code` &lt;script&gt;alert\(&#x27;unsafe&#x27;\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<(?:strong|a|img|code|script)\b/i);
});

test("React rendering keeps Markdown headings, lists, strong text, code, links, and images", () => {
  const html = renderToStaticMarkup(
    <MarkdownArticle
      format="markdown"
      content={[
        "## Heading",
        "",
        "- **important** and `code`",
        "- [source](https://example.com/source)",
        "",
        "![diagram](https://example.com/diagram.png)",
      ].join("\n")}
    />,
  );

  assert.match(html, /<h2>Heading<\/h2>/);
  assert.match(html, /<ul>/);
  assert.match(html, /<strong>important<\/strong>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<a href="https:\/\/example\.com\/source"/);
  assert.match(html, /<img[^>]+src="https:\/\/example\.com\/diagram\.png"/);
});
