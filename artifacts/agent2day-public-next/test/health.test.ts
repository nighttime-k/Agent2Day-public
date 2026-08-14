import assert from "node:assert/strict";
import test from "node:test";

import { GET } from "../src/app/health/route";

test("health is compact, non-cacheable, and non-indexable", async () => {
  const response = GET();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store, max-age=0");
  assert.equal(
    response.headers.get("x-robots-tag"),
    "noindex, nofollow, noarchive",
  );
  assert.deepEqual(await response.json(), {
    status: "ok",
    service: "agent2day-public-web",
  });
});

test("health does not expose environment or build metadata", async () => {
  const body = JSON.stringify(await GET().json());

  assert.doesNotMatch(
    body,
    /revision|commit|sha|environment|api|firebase|secret|token/i,
  );
});
