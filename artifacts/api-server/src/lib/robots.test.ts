import assert from "node:assert/strict";
import test from "node:test";
import { renderRobotsTxt } from "./robots";

function isAllowed(robotsTxt: string, path: string): boolean {
  const matchingRules = robotsTxt
    .split("\n")
    .map((line) => /^(Allow|Disallow):\s*(.+)$/i.exec(line.trim()))
    .filter((match): match is RegExpExecArray => Boolean(match))
    .filter((match) => path.startsWith(match[2]));

  matchingRules.sort((a, b) => b[2].length - a[2].length);
  return matchingRules[0]?.[1].toLowerCase() !== "disallow";
}

test("allows crawler-rendering requests to public APIs", () => {
  const robotsTxt = renderRobotsTxt("https://agent2day.thaiagentstudio.com");
  const publicRequests = [
    "/api/ads",
    "/api/articles?limit=2&status=published&page=1&contentType=deep_dive",
    "/api/articles?limit=50&status=published&page=1&contentType=news",
    "/api/categories",
  ];

  for (const path of publicRequests) {
    assert.equal(isAllowed(robotsTxt, path), true, `${path} should be crawlable`);
  }
});

test("keeps admin pages and non-public APIs blocked", () => {
  const robotsTxt = renderRobotsTxt("https://agent2day.thaiagentstudio.com");

  assert.equal(isAllowed(robotsTxt, "/admin"), false);
  assert.equal(isAllowed(robotsTxt, "/admin/articles"), false);
  assert.equal(isAllowed(robotsTxt, "/api/users"), false);
  assert.equal(isAllowed(robotsTxt, "/api/articles/check?url=https://example.com"), false);
  assert.equal(isAllowed(robotsTxt, "/api/articles/stats"), false);
});

test("uses one policy for every crawler, including Google Inspection Tool", () => {
  const robotsTxt = renderRobotsTxt("https://agent2day.thaiagentstudio.com");

  assert.equal(robotsTxt.match(/^User-agent:/gm)?.length, 1);
  assert.match(robotsTxt, /^User-agent: \*$/m);
  assert.doesNotMatch(robotsTxt, /^User-agent: Google-InspectionTool$/m);
});
