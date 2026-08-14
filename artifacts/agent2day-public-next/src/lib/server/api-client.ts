import "server-only";

import { z, type ZodTypeAny } from "zod";

import { siteConfig } from "../config/site";
import { PublicDataError } from "./errors";
import { logPublicServerEvent } from "./logger";

export const PUBLIC_API_USER_AGENT = "Agent2Day-Next-Public/1.0 (+server-renderer)";

interface PublicApiRequestOptions<TSchema extends ZodTypeAny> {
  path: string;
  operation: string;
  schema: TSchema;
  signal?: AbortSignal;
  timeoutMs?: number;
  baseUrl?: URL;
  fetchImpl?: typeof fetch;
  notFoundOn404?: boolean;
}

function endpointClass(path: string): string {
  const pathname = path.split("?", 1)[0];
  return pathname.replace(/\/api\/articles\/[^/]+$/u, "/api/articles/:identifier");
}

function combineAbortSignals(signals: Array<AbortSignal | undefined>): AbortSignal {
  const active = signals.filter((signal): signal is AbortSignal => Boolean(signal));
  if (active.length === 0) return new AbortController().signal;
  if (active.length === 1) return active[0];
  return AbortSignal.any(active);
}

export async function requestPublicApi<TSchema extends ZodTypeAny>({
  path,
  operation,
  schema,
  signal,
  timeoutMs = siteConfig.publicApiTimeoutMs,
  baseUrl = siteConfig.apiBaseUrl,
  fetchImpl = fetch,
  notFoundOn404 = false,
}: PublicApiRequestOptions<TSchema>): Promise<z.output<TSchema>> {
  const startedAt = performance.now();
  const timeoutController = new AbortController();
  const timeout = setTimeout(() => timeoutController.abort(), timeoutMs);
  const requestSignal = combineAbortSignals([signal, timeoutController.signal]);
  const url = new URL(path, baseUrl);
  let status: number | "network_error" = "network_error";

  try {
    const response = await fetchImpl(url, {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "User-Agent": PUBLIC_API_USER_AGENT,
      },
      signal: requestSignal,
    });
    status = response.status;

    if (!response.ok) {
      const category = response.status === 404 && notFoundOn404 ? "not_found" : "unavailable";
      throw new PublicDataError(
        category,
        category === "not_found" ? "Public content was not found" : "Public API returned a non-success response",
        operation,
        response.status,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      throw new PublicDataError("invalid_response", "Public API response was not valid JSON", operation, response.status, { cause: error });
    }

    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new PublicDataError("invalid_response", "Public API response failed validation", operation, response.status, { cause: parsed.error });
    }

    logPublicServerEvent({
      route: "/",
      operation,
      upstreamEndpointClass: endpointClass(path),
      status,
      durationMs: Math.round(performance.now() - startedAt),
    });
    return parsed.data;
  } catch (error) {
    const publicError = error instanceof PublicDataError
      ? error
      : timeoutController.signal.aborted
        ? new PublicDataError("timeout", "Public API request timed out", operation, undefined, { cause: error })
        : new PublicDataError("unavailable", "Public API request failed", operation, undefined, { cause: error });

    logPublicServerEvent({
      route: "/",
      operation,
      upstreamEndpointClass: endpointClass(path),
      status,
      durationMs: Math.round(performance.now() - startedAt),
      errorCategory: publicError.category,
    });
    throw publicError;
  } finally {
    clearTimeout(timeout);
  }
}

export const JsonObjectSchema = z.record(z.unknown());
