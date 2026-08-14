import assert from "node:assert/strict";
import test from "node:test";

import { SiteConfigurationError } from "../src/lib/config/site";
import { classifyPublicDataError, PublicDataError, publicErrorMessage } from "../src/lib/server/errors";

test("classifies known public data failures", () => {
  for (const category of ["not_found", "unavailable", "invalid_response", "timeout", "configuration"] as const) {
    assert.equal(classifyPublicDataError(new PublicDataError(category, "safe", "test")), category);
    assert.ok(publicErrorMessage(category).length > 0);
  }
});

test("classifies configuration and unknown errors safely", () => {
  assert.equal(classifyPublicDataError(new SiteConfigurationError("bad config")), "configuration");
  assert.equal(classifyPublicDataError(new Error("unexpected")), "unavailable");
});
