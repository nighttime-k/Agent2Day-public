import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(
  new URL("../src/app/globals.css", import.meta.url),
  "utf8",
);

function mediaBlock(maxWidth: number): string {
  const marker = new RegExp(
    `@media\\s*\\(\\s*max-width\\s*:\\s*${maxWidth}px\\s*\\)\\s*\\{`,
  );
  const match = marker.exec(css);
  assert.ok(match, `Expected max-width: ${maxWidth}px media query`);

  const start = match.index + match[0].length;
  let depth = 1;
  for (let index = start; index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    if (css[index] === "}") depth -= 1;
    if (depth === 0) return css.slice(start, index);
  }

  assert.fail(`Unclosed max-width: ${maxWidth}px media query`);
}

test("desktop sidebar remains visible, flex-based, and sticky", () => {
  assert.match(
    css,
    /\.hv2-sidebar\s*\{[^}]*display\s*:\s*flex\s*;[^}]*\}/s,
  );
  assert.match(
    css,
    /\.hv2-sidebar-sticky\s*\{[^}]*position\s*:\s*sticky\s*;[^}]*\}/s,
  );
});

test("responsive sidebar stacks after the one-column feed without being hidden", () => {
  const responsive = mediaBlock(1023);

  assert.doesNotMatch(
    css,
    /\.hv2-sidebar\s*\{[^}]*display\s*:\s*none\s*;?[^}]*\}/s,
  );
  assert.match(
    responsive,
    /\.hv2-layout\s*\{[^}]*grid-template-columns\s*:\s*1fr\s*;?[^}]*\}/s,
  );
  assert.match(
    responsive,
    /\.hv2-sidebar\s*\{[^}]*margin-top\s*:\s*1\.5rem\s*;?[^}]*\}/s,
  );
  assert.match(
    responsive,
    /\.hv2-sidebar-sticky\s*\{[^}]*position\s*:\s*static\s*;?[^}]*\}/s,
  );
});
