import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Request } from "express";
import { hasN8nReadAccess } from "../routes/articles";
import { requireExportAccess } from "../routes/exports";
import { hasWebhookAccess } from "../routes/ingest-webhook";
import {
  hasExportApiAccess,
  secureSecretEqual,
  type ExportKeyEnvironment,
} from "./export-api-auth";

const CURRENT_KEY = "fixture-current-export-key";
const NEXT_KEY = "fixture-next-export-key";

function request(headers: Record<string, string | undefined> = {}): Request {
  const normalizedHeaders = new Map(
    Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]),
  );

  return {
    header(name: string) {
      return normalizedHeaders.get(name.toLowerCase());
    },
  } as Request;
}

function bearer(value: string): Request {
  return request({ authorization: `Bearer ${value}` });
}

function header(value: string): Request {
  return request({ "x-export-api-key": value });
}

test("export auth: required policy accepts current key via Bearer", () => {
  assert.equal(
    hasExportApiAccess(
      request({ authorization: `bEaReR ${CURRENT_KEY}` }),
      "required",
      {
        EXPORT_API_KEY: CURRENT_KEY,
      },
    ),
    true,
  );
});

test("export auth: required policy accepts current key via x-export-api-key", () => {
  assert.equal(
    hasExportApiAccess(header(CURRENT_KEY), "required", {
      EXPORT_API_KEY: CURRENT_KEY,
    }),
    true,
  );
});

test("export auth: required policy accepts next key via Bearer", () => {
  assert.equal(
    hasExportApiAccess(bearer(NEXT_KEY), "required", {
      EXPORT_API_KEY_NEXT: NEXT_KEY,
    }),
    true,
  );
});

test("export auth: required policy accepts next key via x-export-api-key", () => {
  assert.equal(
    hasExportApiAccess(header(NEXT_KEY), "required", {
      EXPORT_API_KEY_NEXT: NEXT_KEY,
    }),
    true,
  );
});

test("export auth: both configured keys are accepted through either request mechanism", () => {
  const environment = {
    EXPORT_API_KEY: CURRENT_KEY,
    EXPORT_API_KEY_NEXT: NEXT_KEY,
  };
  assert.equal(
    hasExportApiAccess(bearer(CURRENT_KEY), "required", environment),
    true,
  );
  assert.equal(
    hasExportApiAccess(header(NEXT_KEY), "required", environment),
    true,
  );
  assert.equal(
    hasExportApiAccess(
      request({
        authorization: "Bearer fixture-wrong-key",
        "x-export-api-key": CURRENT_KEY,
      }),
      "required",
      environment,
    ),
    true,
  );
  assert.equal(
    hasExportApiAccess(
      request({
        authorization: `Bearer ${NEXT_KEY}`,
        "x-export-api-key": "fixture-wrong-key",
      }),
      "required",
      environment,
    ),
    true,
  );
});

test("export auth: incorrect key is rejected", () => {
  assert.equal(
    hasExportApiAccess(bearer("fixture-incorrect-key"), "required", {
      EXPORT_API_KEY: CURRENT_KEY,
    }),
    false,
  );
});

test("export auth: empty presented credentials are rejected", () => {
  const environment = { EXPORT_API_KEY: CURRENT_KEY };
  assert.equal(hasExportApiAccess(request(), "required", environment), false);
  assert.equal(
    hasExportApiAccess(
      request({ authorization: "Bearer   ", "x-export-api-key": "" }),
      "required",
      environment,
    ),
    false,
  );
});

test("export auth: no configured keys fail closed for required policy", () => {
  assert.equal(hasExportApiAccess(bearer(CURRENT_KEY), "required", {}), false);
});

test("export auth: no configured keys preserve open behavior for optional policy", () => {
  assert.equal(hasExportApiAccess(request(), "optional", {}), true);
});

test("export auth: current-only configuration works", () => {
  const environment = { EXPORT_API_KEY: CURRENT_KEY };
  assert.equal(
    hasExportApiAccess(header(CURRENT_KEY), "optional", environment),
    true,
  );
  assert.equal(
    hasExportApiAccess(header(NEXT_KEY), "optional", environment),
    false,
  );
});

test("export auth: next-only configuration works", () => {
  const environment = { EXPORT_API_KEY_NEXT: NEXT_KEY };
  assert.equal(
    hasExportApiAccess(bearer(NEXT_KEY), "optional", environment),
    true,
  );
  assert.equal(
    hasExportApiAccess(bearer(CURRENT_KEY), "optional", environment),
    false,
  );
});

test("export auth: whitespace-only configured values are ignored", () => {
  const environment = { EXPORT_API_KEY: "  ", EXPORT_API_KEY_NEXT: "\t" };
  assert.equal(hasExportApiAccess(request(), "required", environment), false);
  assert.equal(hasExportApiAccess(request(), "optional", environment), true);
});

test("export auth: different-length invalid candidate does not throw", () => {
  assert.doesNotThrow(() =>
    secureSecretEqual("short", "fixture-much-longer-expected-secret"),
  );
  assert.equal(
    secureSecretEqual("short", "fixture-much-longer-expected-secret"),
    false,
  );
  assert.equal(secureSecretEqual("", CURRENT_KEY), false);
});

test("export auth: results and diagnostics do not expose either credential", () => {
  const captured: unknown[] = [];
  const originalError = console.error;
  const originalLog = console.log;
  const originalWarn = console.warn;
  console.error = (...args: unknown[]) => void captured.push(...args);
  console.log = (...args: unknown[]) => void captured.push(...args);
  console.warn = (...args: unknown[]) => void captured.push(...args);

  try {
    const result = hasExportApiAccess(bearer(NEXT_KEY), "required", {
      EXPORT_API_KEY: CURRENT_KEY,
      EXPORT_API_KEY_NEXT: NEXT_KEY,
    });
    const serializedResult = JSON.stringify({ result });
    assert.equal(result, true);
    assert.doesNotMatch(serializedResult, new RegExp(CURRENT_KEY));
    assert.doesNotMatch(serializedResult, new RegExp(NEXT_KEY));
    assert.deepEqual(captured, []);
  } finally {
    console.error = originalError;
    console.log = originalLog;
    console.warn = originalWarn;
  }
});

const BOTH_KEYS: ExportKeyEnvironment = {
  EXPORT_API_KEY: CURRENT_KEY,
  EXPORT_API_KEY_NEXT: NEXT_KEY,
};

test("route connection: ingest accepts the current key", () => {
  assert.equal(hasWebhookAccess(bearer(CURRENT_KEY), BOTH_KEYS), true);
});

test("route connection: ingest accepts the next key", () => {
  assert.equal(hasWebhookAccess(header(NEXT_KEY), BOTH_KEYS), true);
});

test("route connection: ingest rejects a wrong key", () => {
  assert.equal(hasWebhookAccess(bearer("fixture-wrong-key"), BOTH_KEYS), false);
});

test("route connection: ingest rejects access when no key is configured", () => {
  assert.equal(hasWebhookAccess(request(), {}), false);
});

test("route connection: export accepts the current key when configured", () => {
  assert.equal(requireExportAccess(header(CURRENT_KEY), BOTH_KEYS), true);
});

test("route connection: export accepts the next key", () => {
  assert.equal(requireExportAccess(bearer(NEXT_KEY), BOTH_KEYS), true);
});

test("route connection: export rejects a wrong key when configured", () => {
  assert.equal(
    requireExportAccess(header("fixture-wrong-key"), BOTH_KEYS),
    false,
  );
});

test("route connection: export preserves open behavior with no configured keys", () => {
  assert.equal(requireExportAccess(request(), {}), true);
});

test("route connection: articles check accepts the current key", () => {
  assert.equal(hasN8nReadAccess(bearer(CURRENT_KEY), BOTH_KEYS), true);
});

test("route connection: articles check accepts the next key", () => {
  assert.equal(hasN8nReadAccess(header(NEXT_KEY), BOTH_KEYS), true);
});

test("route connection: articles check rejects a wrong key when configured", () => {
  assert.equal(hasN8nReadAccess(bearer("fixture-wrong-key"), BOTH_KEYS), false);
});

test("route connection: articles check preserves open behavior with no configured keys", () => {
  assert.equal(hasN8nReadAccess(request(), {}), true);
});

test("source guard: route modules delegate export credential reads to the shared utility", () => {
  for (const relativePath of [
    "../routes/ingest-webhook.ts",
    "../routes/exports.ts",
    "../routes/articles.ts",
  ]) {
    const source = readFileSync(new URL(relativePath, import.meta.url), "utf8");
    assert.doesNotMatch(source, /process\.env\.EXPORT_API_KEY(?:_NEXT)?/);
    assert.match(source, /hasExportApiAccess/);
  }

  const utilitySource = readFileSync(
    new URL("./export-api-auth.ts", import.meta.url),
    "utf8",
  );
  assert.match(utilitySource, /environment\.EXPORT_API_KEY/);
  assert.match(utilitySource, /environment\.EXPORT_API_KEY_NEXT/);
});

test("source guard: Playground cannot fall back to GITHUB_TOKEN", () => {
  const source = readFileSync(
    new URL("../routes/playground.ts", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(source, /process\.env\.GITHUB_TOKEN/);
  assert.match(source, /process\.env\.GITHUB_MODELS_API_KEY/);
  assert.match(source, /GITHUB_MODELS_API_KEY is not set/);
  assert.match(source, /Missing GITHUB_MODELS_API_KEY for GitHub Models/);
});

test("source guard: shared-secret equality remains timing-safe", () => {
  const source = readFileSync(
    new URL("./export-api-auth.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /timingSafeEqual\(candidateDigest, expectedDigest\)/);
  assert.doesNotMatch(source, /candidate\s*===\s*expected/);
});

test("source guard: auth utility accepts headers only and does not log credentials", () => {
  const source = readFileSync(
    new URL("./export-api-auth.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /header\("authorization"\)/);
  assert.match(source, /header\("x-export-api-key"\)/);
  assert.doesNotMatch(source, /\.query|\.cookies?|console\.|logger\./);
});
