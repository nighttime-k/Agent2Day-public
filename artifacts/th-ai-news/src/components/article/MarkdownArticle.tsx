import { Fragment, type ReactNode } from "react";
import {
  CANONICAL_PRODUCTION_ORIGIN,
  parseArticleBlocks,
  parseInlineNodes,
  safeContentUrl,
  type ArticleBlock,
  type ArticleContentFormat,
} from "@workspace/article-presentation";

function isExternalUrl(value: string): boolean {
  if (!/^https?:/i.test(value)) return false;

  try {
    return new URL(value).origin !== CANONICAL_PRODUCTION_ORIGIN;
  } catch {
    return false;
  }
}

function renderInline(text: string, format: ArticleContentFormat): ReactNode {
  if (format === "plain") return text;

  return parseInlineNodes(text).map((node, index) => {
    if (node.type === "strong") return <strong key={index}>{node.text}</strong>;
    if (node.type === "code") return <code key={index}>{node.text}</code>;
    if (node.type === "link") {
      const href = safeContentUrl(node.url);
      if (!href) return <span key={index}>{node.text}</span>;

      const isExternal = isExternalUrl(href);
      return (
        <a
          key={index}
          href={href}
          target={isExternal ? "_blank" : undefined}
          rel={isExternal ? "noopener noreferrer" : undefined}
        >
          {node.text}
        </a>
      );
    }
    if (node.type === "image") {
      const src = safeContentUrl(node.url);
      if (!src) return null;
      return (
        <img
          key={index}
          src={src}
          alt={node.alt}
          loading="lazy"
          decoding="async"
          className="inline-block max-h-[560px] max-w-full rounded-xl object-contain"
        />
      );
    }

    return <Fragment key={index}>{node.text}</Fragment>;
  });
}

function renderBlock(
  block: ArticleBlock,
  key: number,
  format: ArticleContentFormat,
): ReactNode {
  if (block.type === "heading") {
    if (block.level === 2) return <h2 key={key}>{renderInline(block.text, format)}</h2>;
    if (block.level === 3) return <h3 key={key}>{renderInline(block.text, format)}</h3>;
    return <h4 key={key}>{renderInline(block.text, format)}</h4>;
  }
  if (block.type === "paragraph") {
    return <p key={key} className="whitespace-pre-line">{renderInline(block.text, format)}</p>;
  }
  if (block.type === "blockquote") {
    return <blockquote key={key} className="whitespace-pre-line">{renderInline(block.text, format)}</blockquote>;
  }
  if (block.type === "unordered-list") {
    return <ul key={key}>{block.items.map((item, index) => <li key={index}>{renderInline(item, format)}</li>)}</ul>;
  }
  if (block.type === "ordered-list") {
    return <ol key={key}>{block.items.map((item, index) => <li key={index}>{renderInline(item, format)}</li>)}</ol>;
  }
  if (block.type === "image") {
    const src = safeContentUrl(block.url);
    if (!src) return null;

    return (
      <figure key={key} className="not-prose my-8 overflow-hidden rounded-xl bg-muted">
        <img
          src={src}
          alt={block.alt}
          loading="lazy"
          decoding="async"
          className="max-h-[560px] w-full object-cover"
        />
        {block.alt ? <figcaption className="px-3 py-2 text-sm text-muted-foreground">{block.alt}</figcaption> : null}
      </figure>
    );
  }

  return <hr key={key} />;
}

export function MarkdownArticle({
  content,
  format = "markdown",
  renderAfterBlock,
}: {
  content: string;
  format?: ArticleContentFormat;
  renderAfterBlock?: (index: number, total: number) => ReactNode;
}) {
  const blocks = parseArticleBlocks(content, format);

  return (
    <>
      {blocks.map((block, index) => (
        <Fragment key={index}>
          {renderBlock(block, index, format)}
          {renderAfterBlock?.(index, blocks.length)}
        </Fragment>
      ))}
    </>
  );
}
