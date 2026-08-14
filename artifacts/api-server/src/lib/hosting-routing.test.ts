import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

interface HostingRewrite {
  source?: string;
  destination?: string;
  run?: {
    serviceId?: string;
    region?: string;
    pinTag?: boolean;
  };
}

interface HostingHeader {
  source?: string;
  headers?: Array<{ key?: string; value?: string }>;
}

const firebaseConfigPath = fileURLToPath(new URL("../../../../firebase.json", import.meta.url));
const firebaseConfig = JSON.parse(readFileSync(firebaseConfigPath, "utf8")) as {
  hosting?: {
    public?: string;
    rewrites?: HostingRewrite[];
    headers?: HostingHeader[];
  };
};
const rewrites = firebaseConfig.hosting?.rewrites ?? [];
const headers = firebaseConfig.hosting?.headers ?? [];

function getRewrite(source: string): HostingRewrite {
  const rewrite = rewrites.find((candidate) => candidate.source === source);
  assert.ok(rewrite, `Expected Firebase Hosting rewrite for ${source}`);
  return rewrite;
}

test("Firebase Hosting deploys the dedicated static-only artifact", () => {
  assert.equal(firebaseConfig.hosting?.public, "artifacts/firebase-hosting/public");
});

test("Firebase Hosting routes every application and dynamic policy path to Cloud Run", () => {
  const serviceSources = [
    "/api/**",
    "/article/**",
    "/deep-dive",
    "/deep-dive/**",
    "/admin",
    "/admin/**",
    "/",
    "/robots.txt",
    "/sitemap.xml",
    "/news-sitemap.xml",
    "/llms.txt",
    "/ads.txt",
  ];

  for (const source of serviceSources) {
    assert.deepEqual(getRewrite(source).run, {
      serviceId: "api-server",
      region: "asia-east1",
      pinTag: true,
    });
  }
});

test("specific Cloud Run rewrite rules precede their broader family patterns", () => {
  const indexOf = (source: string) => rewrites.findIndex((rewrite) => rewrite.source === source);
  assert.ok(indexOf("/deep-dive") < indexOf("/deep-dive/**"));
  assert.ok(indexOf("/admin") < indexOf("/admin/**"));
  assert.ok(rewrites.every((rewrite) => rewrite.source !== "**" && rewrite.source !== "/**"));
});

test("Firebase Hosting has no static SPA rewrite, including for Admin and unknown routes", () => {
  const spaDestinations = rewrites
    .filter((rewrite) => rewrite.destination === "/index.html")
    .map((rewrite) => rewrite.source);
  assert.deepEqual(spaDestinations, []);
});

function headerValue(source: string, key: string): string | undefined {
  return headers
    .find((candidate) => candidate.source === source)
    ?.headers?.find((header) => header.key?.toLowerCase() === key.toLowerCase())
    ?.value;
}

test("UA-varying HTML is no-store while hashed assets stay immutable", () => {
  for (const source of ["/", "/article/**", "/deep-dive", "/deep-dive/**"]) {
    assert.equal(headerValue(source, "Cache-Control"), "no-cache, no-store");
    assert.equal(headerValue(source, "Vary"), "User-Agent");
  }
  for (const source of ["/admin", "/admin/**"]) {
    assert.equal(headerValue(source, "Cache-Control"), "no-cache, no-store");
  }
  assert.equal(
    headerValue("/assets/**", "Cache-Control"),
    "public, max-age=31536000, immutable",
  );
});
