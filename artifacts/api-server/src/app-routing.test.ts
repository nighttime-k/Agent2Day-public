import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import type { Express } from "express";

const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X) AppleWebKit/537.36 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)",
] as const;

let server: Server | undefined;
let origin = "";
let fixtureDirectory = "";
let previousNodeEnv: string | undefined;
let previousTestFrontendDistPath: string | undefined;

before(async () => {
  fixtureDirectory = await mkdtemp(path.join(tmpdir(), "agent2day-spa-fixture-"));
  await writeFile(
    path.join(fixtureDirectory, "index.html"),
    "<!doctype html><html><body><div id=\"root\"></div></body></html>",
    "utf8",
  );
  previousNodeEnv = process.env.NODE_ENV;
  previousTestFrontendDistPath = process.env.P0_TEST_FRONTEND_DIST_PATH;
  process.env.NODE_ENV = "test";
  process.env.P0_TEST_FRONTEND_DIST_PATH = fixtureDirectory;
  const app = (await import("./app")).default as Express;
  server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server!.once("error", reject);
    server!.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  origin = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server!.close((error) => error ? reject(error) : resolve());
    });
  }
  if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previousNodeEnv;
  if (previousTestFrontendDistPath === undefined)
    delete process.env.P0_TEST_FRONTEND_DIST_PATH;
  else process.env.P0_TEST_FRONTEND_DIST_PATH = previousTestFrontendDistPath;
  if (fixtureDirectory) await rm(fixtureDirectory, { recursive: true, force: true });
});

test("real application returns HTTP 404 for unknown public and API routes for every User-Agent", async (t) => {
  for (const userAgent of USER_AGENTS) {
    await t.test(userAgent, async () => {
      const publicResponse = await fetch(`${origin}/definitely-unknown-public-route`, {
        headers: { "user-agent": userAgent },
      });
      assert.equal(publicResponse.status, 404);
      assert.equal(await publicResponse.text(), "Not Found");

      const apiResponse = await fetch(`${origin}/api/definitely-unknown-api-route`, {
        headers: { "user-agent": userAgent },
      });
      assert.equal(apiResponse.status, 404);
      assert.deepEqual(await apiResponse.json(), { error: "API route not found" });
    });
  }
});

test("real application preserves direct Admin SPA entry points", async () => {
  for (const path of ["/admin", "/admin/news", "/admin/nested/route"]) {
    const response = await fetch(`${origin}${path}`, {
      headers: { "user-agent": USER_AGENTS[0] },
    });
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html/i);
    assert.equal(response.headers.get("cache-control"), "no-cache, no-store");
    assert.match(await response.text(), /<div id="root"><\/div>/);
  }
});

test("real application marks browser SPA HTML as User-Agent varying and no-store", async () => {
  for (const path of ["/", "/deep-dive"]) {
    const response = await fetch(`${origin}${path}`, {
      headers: { "user-agent": USER_AGENTS[0] },
    });
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("vary") ?? "", /User-Agent/i, path);
    assert.equal(response.headers.get("cache-control"), "no-cache, no-store", path);
    assert.match(await response.text(), /<div id="root"><\/div>/, path);
  }
});

test("real application handles ADDITIONAL_ALLOWED_ORIGINS and rejects disallowed origins with 403", async () => {
  const previousEnv = process.env.ADDITIONAL_ALLOWED_ORIGINS;
  const previewOrigin = "https://your-preview-project.asia-east1.hosted.app";
  try {
    process.env.ADDITIONAL_ALLOWED_ORIGINS = previewOrigin;

    // Allowed origins: previewOrigin, localhost, production domain
    for (const allowedOrigin of [
      previewOrigin,
      "http://localhost:5173",
      "https://agent2day.thaiagentstudio.com",
    ]) {
      const response = await fetch(`${origin}/admin`, {
        headers: {
          "user-agent": USER_AGENTS[0],
          "origin": allowedOrigin,
        },
      });
      assert.equal(response.status, 200, `Allowed origin ${allowedOrigin} should return 200`);
      assert.equal(
        response.headers.get("access-control-allow-origin"),
        allowedOrigin,
        `Allowed origin ${allowedOrigin} header match`,
      );
    }

    // Server-to-server request without Origin header
    const noOriginResponse = await fetch(`${origin}/admin`, {
      headers: {
        "user-agent": USER_AGENTS[0],
      },
    });
    assert.equal(noOriginResponse.status, 200, "Server-to-server request without Origin should return 200");

    // Rejected origins
    const rejectedOrigins = [
      "https://evil-agent2day.example.hosted.app",
      "https://your-preview-project.asia-east1.hosted.app.attacker.example",
      "http://your-preview-project.asia-east1.hosted.app",
      "https://your-preview-project.asia-east1.hosted.app/path",
      "https://your-preview-project.asia-east1.hosted.app?query=1",
      "https://your-preview-project.asia-east1.hosted.app#hash",
      "https://user:password@preview.example.com",
      "not-a-valid-url",
    ];

    for (const rejectedOrigin of rejectedOrigins) {
      const response = await fetch(`${origin}/admin`, {
        headers: {
          "user-agent": USER_AGENTS[0],
          "origin": rejectedOrigin,
        },
      });
      assert.equal(response.status, 403, `Rejected origin ${rejectedOrigin} should return 403`);
      const body = await response.json();
      assert.deepEqual(body, { error: "CORS origin rejected" });
    }
  } finally {
    process.env.ADDITIONAL_ALLOWED_ORIGINS = previousEnv;
  }
});
