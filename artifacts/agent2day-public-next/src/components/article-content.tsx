import Link from "next/link";
import type { ReactNode } from "react";
import {
  parseArticleBlocks,
  parseInlineNodes,
  type ArticleContentFormat,
} from "@workspace/article-presentation";

import { CANONICAL_SITE_URL } from "../lib/config/site";
import { safePublicContentUrl } from "../lib/content-url";

function inlineContent(text: string, format: ArticleContentFormat): ReactNode {
  if (format === "plain") return text;

  return parseInlineNodes(text).map((node, index) => {
    const key = `${node.type}-${index}`;
    if (node.type === "strong") return <strong key={key}>{node.text}</strong>;
    if (node.type === "code") return <code key={key}>{node.text}</code>;
    if (node.type === "link") {
      const href = safePublicContentUrl(node.url);
      if (!href) return <span key={key}>{node.text}</span>;
      if (href.startsWith("/") && !href.startsWith("//")) {
        return <Link key={key} href={href}>{node.text}</Link>;
      }
      const external = new URL(href, CANONICAL_SITE_URL).origin !== CANONICAL_SITE_URL;
      return <a key={key} href={href} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined}>{node.text}</a>;
    }
    if (node.type === "image") {
      const src = safePublicContentUrl(node.url);
      return src ? <img key={key} src={src} alt={node.alt} loading="lazy" decoding="async" /> : null;
    }
    return <span key={key}>{node.text}</span>;
  });
}

export function ArticleContent({ content, format }: { content: string; format: ArticleContentFormat }) {
  const blocks = parseArticleBlocks(content, format);

  return (
    <div className="article-body" data-content-complete="true">
      {blocks.map((block, index) => {
        const key = `${block.type}-${index}`;
        if (block.type === "heading") {
          const children = inlineContent(block.text, format);
          if (block.level === 2) return <h2 key={key}>{children}</h2>;
          if (block.level === 3) return <h3 key={key}>{children}</h3>;
          return <h4 key={key}>{children}</h4>;
        }
        if (block.type === "paragraph") return <p key={key}>{inlineContent(block.text, format)}</p>;
        if (block.type === "blockquote") return <blockquote key={key}>{inlineContent(block.text, format)}</blockquote>;
        if (block.type === "unordered-list") {
          return <ul key={key}>{block.items.map((item, itemIndex) => <li key={`${key}-${itemIndex}`}>{inlineContent(item, format)}</li>)}</ul>;
        }
        if (block.type === "ordered-list") {
          return <ol key={key}>{block.items.map((item, itemIndex) => <li key={`${key}-${itemIndex}`}>{inlineContent(item, format)}</li>)}</ol>;
        }
        if (block.type === "image") {
          const src = safePublicContentUrl(block.url);
          return src ? (
            <figure key={key}>
              <img src={src} alt={block.alt} loading="lazy" decoding="async" />
              {block.alt ? <figcaption>{block.alt}</figcaption> : null}
            </figure>
          ) : null;
        }
        return <hr key={key} />;
      })}
    </div>
  );
}
