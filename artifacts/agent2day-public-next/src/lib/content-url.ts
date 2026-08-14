import { safeContentUrl } from "@workspace/article-presentation";

import { CANONICAL_SITE_URL } from "./config/site";

export function safePublicContentUrl(value: unknown): string | null {
  const safe = safeContentUrl(value);
  if (!safe) return null;
  try {
    const url = new URL(safe, CANONICAL_SITE_URL);
    return url.username || url.password ? null : safe;
  } catch {
    return null;
  }
}
