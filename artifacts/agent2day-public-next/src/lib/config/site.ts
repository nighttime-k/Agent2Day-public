import { z } from "zod";

export const SITE_NAME = "Agent2Day";
export const CANONICAL_SITE_URL = "https://agent2day.thaiagentstudio.com";
export const DEFAULT_LOCALE = "th_TH";
export const DEFAULT_LANGUAGE = "th";
export const DEFAULT_TIME_ZONE = "Asia/Bangkok";
export const DEFAULT_DESCRIPTION =
  "อัปเดตข่าวสารและบทวิเคราะห์ด้าน AI และเทคโนโลยีจาก Agent2Day";

const DeploymentEnvironmentSchema = z.enum([
  "development",
  "test",
  "preview",
  "production",
]);

const BooleanStringSchema = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const SiteEnvironmentSchema = z.object({
  DEPLOYMENT_ENVIRONMENT: DeploymentEnvironmentSchema,
  API_BASE_URL: z.string().url(),
  PUBLIC_WEB_ORIGIN: z.string().url(),
  CANONICAL_SITE_URL: z.string().url(),
  PUBLIC_WEB_INDEXING_ENABLED: BooleanStringSchema,
  PUBLIC_API_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(5_000),
});

export type DeploymentEnvironment = z.infer<typeof DeploymentEnvironmentSchema>;

export interface SiteConfig {
  siteName: typeof SITE_NAME;
  canonicalSiteUrl: URL;
  defaultLocale: typeof DEFAULT_LOCALE;
  defaultLanguage: typeof DEFAULT_LANGUAGE;
  defaultTimeZone: typeof DEFAULT_TIME_ZONE;
  apiBaseUrl: URL;
  publicWebOrigin: URL;
  deploymentEnvironment: DeploymentEnvironment;
  publicWebIndexingEnabled: boolean;
  publicApiTimeoutMs: number;
}

export type PublicSiteEnvironment = Readonly<Record<string, string | undefined>>;

function environmentFallback(env: PublicSiteEnvironment): DeploymentEnvironment {
  if (env.NODE_ENV === "test") return "test";
  if (env.NODE_ENV === "development") return "development";
  // A production-mode Next build is still a non-indexable preview until the
  // deployment is explicitly classified as production.
  return "preview";
}

function assertOrigin(name: string, url: URL): void {
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new SiteConfigurationError(`${name} must be an HTTP(S) origin without credentials, path, query, or fragment`);
  }
}

export class SiteConfigurationError extends Error {
  readonly category = "configuration" as const;

  constructor(message: string) {
    super(message);
    this.name = "SiteConfigurationError";
  }
}

export function resolveSiteConfig(env: PublicSiteEnvironment = process.env): SiteConfig {
  const deploymentEnvironment = env.DEPLOYMENT_ENVIRONMENT ?? environmentFallback(env);
  const apiBaseUrlValue = env.API_BASE_URL ?? (
    deploymentEnvironment === "production" ? undefined : "http://127.0.0.1:3000"
  );

  const candidate = {
    DEPLOYMENT_ENVIRONMENT: deploymentEnvironment,
    API_BASE_URL: apiBaseUrlValue,
    PUBLIC_WEB_ORIGIN: env.PUBLIC_WEB_ORIGIN ?? "http://127.0.0.1:3100",
    CANONICAL_SITE_URL: env.CANONICAL_SITE_URL ?? CANONICAL_SITE_URL,
    PUBLIC_WEB_INDEXING_ENABLED: env.PUBLIC_WEB_INDEXING_ENABLED ?? "false",
    PUBLIC_API_TIMEOUT_MS: env.PUBLIC_API_TIMEOUT_MS ?? "5000",
  };

  const parsed = SiteEnvironmentSchema.safeParse(candidate);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".") || "configuration");
    throw new SiteConfigurationError(`Invalid public site configuration: ${Array.from(new Set(fields)).join(", ")}`);
  }

  const canonicalSiteUrl = new URL(parsed.data.CANONICAL_SITE_URL);
  const apiBaseUrl = new URL(parsed.data.API_BASE_URL);
  const publicWebOrigin = new URL(parsed.data.PUBLIC_WEB_ORIGIN);
  assertOrigin("CANONICAL_SITE_URL", canonicalSiteUrl);
  assertOrigin("API_BASE_URL", apiBaseUrl);
  assertOrigin("PUBLIC_WEB_ORIGIN", publicWebOrigin);

  if (canonicalSiteUrl.origin !== CANONICAL_SITE_URL) {
    throw new SiteConfigurationError(`CANONICAL_SITE_URL must be ${CANONICAL_SITE_URL}`);
  }
  if (
    parsed.data.DEPLOYMENT_ENVIRONMENT === "production" &&
    publicWebOrigin.origin !== CANONICAL_SITE_URL
  ) {
    throw new SiteConfigurationError(`Production PUBLIC_WEB_ORIGIN must be ${CANONICAL_SITE_URL}`);
  }
  if (parsed.data.DEPLOYMENT_ENVIRONMENT === "production") {
    const hostname = apiBaseUrl.hostname.toLowerCase();
    const isLoopback =
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "::1" ||
      hostname === "[::1]" ||
      /^127(?:\.|$)/u.test(hostname);

    if (apiBaseUrl.protocol !== "https:") {
      throw new SiteConfigurationError("Production API_BASE_URL must use HTTPS");
    }
    if (isLoopback) {
      throw new SiteConfigurationError("Production API_BASE_URL must not use a loopback host");
    }
  }

  return {
    siteName: SITE_NAME,
    canonicalSiteUrl,
    defaultLocale: DEFAULT_LOCALE,
    defaultLanguage: DEFAULT_LANGUAGE,
    defaultTimeZone: DEFAULT_TIME_ZONE,
    apiBaseUrl,
    publicWebOrigin,
    deploymentEnvironment: parsed.data.DEPLOYMENT_ENVIRONMENT,
    publicWebIndexingEnabled: parsed.data.PUBLIC_WEB_INDEXING_ENABLED,
    publicApiTimeoutMs: parsed.data.PUBLIC_API_TIMEOUT_MS,
  };
}

export const siteConfig = resolveSiteConfig();
export const API_BASE_URL = siteConfig.apiBaseUrl.toString().replace(/\/$/, "");
export const DEPLOYMENT_ENVIRONMENT = siteConfig.deploymentEnvironment;
