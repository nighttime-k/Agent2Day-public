import assert from "node:assert/strict";
import test from "node:test";

import { getRobotsPolicy, isProductionPublicWeb, shouldSubmitSitemap } from "../src/lib/config/robots";
import { CANONICAL_SITE_URL, resolveSiteConfig, SiteConfigurationError, type PublicSiteEnvironment } from "../src/lib/config/site";

function environment(overrides: PublicSiteEnvironment = {}): PublicSiteEnvironment {
  return {
    DEPLOYMENT_ENVIRONMENT: "preview",
    API_BASE_URL: "http://127.0.0.1:3000",
    PUBLIC_WEB_ORIGIN: "https://preview.example.test",
    CANONICAL_SITE_URL,
    PUBLIC_WEB_INDEXING_ENABLED: "false",
    ...overrides,
  };
}

const VALID_PRODUCTION_API_ORIGIN = "https://api.example.test";

test("development without API_BASE_URL uses the localhost default", () => {
  const config = resolveSiteConfig(environment({
    DEPLOYMENT_ENVIRONMENT: "development",
    API_BASE_URL: undefined,
  }));
  assert.equal(config.apiBaseUrl.origin, "http://127.0.0.1:3000");
});

test("preview without API_BASE_URL uses the localhost default", () => {
  const config = resolveSiteConfig(environment({ API_BASE_URL: undefined }));
  assert.equal(config.apiBaseUrl.origin, "http://127.0.0.1:3000");
});

test("production requires an explicit API_BASE_URL", () => {
  assert.throws(
    () => resolveSiteConfig(environment({
      DEPLOYMENT_ENVIRONMENT: "production",
      API_BASE_URL: undefined,
      PUBLIC_WEB_ORIGIN: CANONICAL_SITE_URL,
    })),
    SiteConfigurationError,
  );
});

test("production API_BASE_URL must use HTTPS", () => {
  assert.throws(
    () => resolveSiteConfig(environment({
      DEPLOYMENT_ENVIRONMENT: "production",
      API_BASE_URL: "http://api.example.test",
      PUBLIC_WEB_ORIGIN: CANONICAL_SITE_URL,
    })),
    /must use HTTPS/,
  );
});

test("production API_BASE_URL must not use a loopback host", () => {
  assert.throws(
    () => resolveSiteConfig(environment({
      DEPLOYMENT_ENVIRONMENT: "production",
      API_BASE_URL: "https://127.0.0.1",
      PUBLIC_WEB_ORIGIN: CANONICAL_SITE_URL,
    })),
    /must not use a loopback host/,
  );
});

test("production accepts a valid explicit HTTPS API origin", () => {
  const config = resolveSiteConfig(environment({
    DEPLOYMENT_ENVIRONMENT: "production",
    API_BASE_URL: VALID_PRODUCTION_API_ORIGIN,
    PUBLIC_WEB_ORIGIN: CANONICAL_SITE_URL,
  }));
  assert.equal(config.apiBaseUrl.origin, VALID_PRODUCTION_API_ORIGIN);
});

test("production rejects credentials, paths, queries, and fragments in API_BASE_URL", () => {
  for (const invalid of [
    "https://user:password@api.example.test",
    "https://api.example.test/v1",
    "https://api.example.test?version=1",
    "https://api.example.test#fragment",
  ]) {
    assert.throws(
      () => resolveSiteConfig(environment({
        DEPLOYMENT_ENVIRONMENT: "production",
        API_BASE_URL: invalid,
        PUBLIC_WEB_ORIGIN: CANONICAL_SITE_URL,
      })),
      SiteConfigurationError,
    );
  }
});

for (const deploymentEnvironment of ["development", "test", "preview"] as const) {
  test(`${deploymentEnvironment} remains noindex and does not submit a sitemap`, () => {
    const config = resolveSiteConfig(environment({ DEPLOYMENT_ENVIRONMENT: deploymentEnvironment }));
    assert.equal(isProductionPublicWeb(config), false);
    assert.deepEqual(getRobotsPolicy(config), {
      index: false,
      follow: false,
      nocache: true,
      googleBot: { index: false, follow: false, noimageindex: true },
    });
    assert.equal(shouldSubmitSitemap(config), false);
  });
}

test("production indexing needs an explicit enabled flag and canonical origin", () => {
  const disabled = resolveSiteConfig(environment({
    DEPLOYMENT_ENVIRONMENT: "production",
    API_BASE_URL: VALID_PRODUCTION_API_ORIGIN,
    PUBLIC_WEB_ORIGIN: CANONICAL_SITE_URL,
  }));
  assert.equal(isProductionPublicWeb(disabled), false);

  const enabled = resolveSiteConfig(environment({
    DEPLOYMENT_ENVIRONMENT: "production",
    API_BASE_URL: VALID_PRODUCTION_API_ORIGIN,
    PUBLIC_WEB_ORIGIN: CANONICAL_SITE_URL,
    PUBLIC_WEB_INDEXING_ENABLED: "true",
  }));
  assert.equal(isProductionPublicWeb(enabled), true);
  assert.deepEqual(getRobotsPolicy(enabled), { index: true, follow: true });
  assert.equal(shouldSubmitSitemap(enabled), true);
});

test("missing explicit deployment values fail closed to a preview configuration", () => {
  const config = resolveSiteConfig({ NODE_ENV: "production" });
  assert.equal(config.deploymentEnvironment, "preview");
  assert.equal(isProductionPublicWeb(config), false);
  assert.equal(config.canonicalSiteUrl.origin, CANONICAL_SITE_URL);
});

test("malformed and conflicting URLs fail clearly", () => {
  assert.throws(
    () => resolveSiteConfig(environment({ API_BASE_URL: "not-a-url" })),
    SiteConfigurationError,
  );
  assert.throws(
    () => resolveSiteConfig(environment({ CANONICAL_SITE_URL: "https://duplicate.example" })),
    /CANONICAL_SITE_URL must be/,
  );
  assert.throws(
    () => resolveSiteConfig(environment({ API_BASE_URL: "https://user:password@example.com" })),
    /without credentials/,
  );
});

test("production requires the fixed public origin", () => {
  assert.throws(
    () => resolveSiteConfig(environment({
      DEPLOYMENT_ENVIRONMENT: "production",
      API_BASE_URL: VALID_PRODUCTION_API_ORIGIN,
      PUBLIC_WEB_ORIGIN: "https://preview.example.test",
      PUBLIC_WEB_INDEXING_ENABLED: "true",
    })),
    /Production PUBLIC_WEB_ORIGIN/,
  );
});

test("production fails when PUBLIC_WEB_ORIGIN is missing", () => {
  assert.throws(
    () => resolveSiteConfig(environment({
      DEPLOYMENT_ENVIRONMENT: "production",
      API_BASE_URL: VALID_PRODUCTION_API_ORIGIN,
      PUBLIC_WEB_ORIGIN: undefined,
    })),
    /Production PUBLIC_WEB_ORIGIN/,
  );
});

test("production succeeds with canonical PUBLIC_WEB_ORIGIN", () => {
  const config = resolveSiteConfig(environment({
    DEPLOYMENT_ENVIRONMENT: "production",
    API_BASE_URL: VALID_PRODUCTION_API_ORIGIN,
    PUBLIC_WEB_ORIGIN: CANONICAL_SITE_URL,
  }));
  assert.equal(config.publicWebOrigin?.origin, CANONICAL_SITE_URL);
});
