import { createHash, timingSafeEqual } from "node:crypto";
import type { Request } from "express";

export type ExportAccessPolicy = "required" | "optional";

export interface ExportKeyEnvironment {
  EXPORT_API_KEY?: string;
  EXPORT_API_KEY_NEXT?: string;
}

type ExportCredentialRequest = Pick<Request, "header">;

function configuredExportKeys(environment: ExportKeyEnvironment): string[] {
  return [environment.EXPORT_API_KEY, environment.EXPORT_API_KEY_NEXT].filter(
    (value): value is string => Boolean(value?.trim()),
  );
}

function presentedExportCredentials(req: ExportCredentialRequest): string[] {
  const authHeader = req.header("authorization") ?? "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const apiKeyHeader = req.header("x-export-api-key") ?? "";

  return [bearerToken, apiKeyHeader].filter(Boolean);
}

export function secureSecretEqual(
  candidate: string,
  expected: string,
): boolean {
  if (!candidate || !expected) return false;

  const candidateDigest = createHash("sha256")
    .update(candidate, "utf8")
    .digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();

  return timingSafeEqual(candidateDigest, expectedDigest);
}

export function hasExportApiAccess(
  req: ExportCredentialRequest,
  policy: ExportAccessPolicy,
  environment: ExportKeyEnvironment = process.env,
): boolean {
  const configuredKeys = configuredExportKeys(environment);
  if (configuredKeys.length === 0) return policy === "optional";

  const presentedCredentials = presentedExportCredentials(req);
  let matched = false;

  for (const candidate of presentedCredentials) {
    for (const expected of configuredKeys) {
      matched = secureSecretEqual(candidate, expected) || matched;
    }
  }

  return matched;
}
