import { NextResponse } from "next/server";

type ProxyEnvironment = Readonly<Record<string, string | undefined>>;

export const PREVIEW_ROBOTS_HEADER = "noindex, nofollow, noarchive";

export function isPublicIndexingEnabled(
  env: ProxyEnvironment = process.env,
): boolean {
  return (
    env.DEPLOYMENT_ENVIRONMENT === "production" &&
    env.PUBLIC_WEB_INDEXING_ENABLED === "true"
  );
}

export function proxy() {
  const response = NextResponse.next();
  if (!isPublicIndexingEnabled()) {
    response.headers.set("X-Robots-Tag", PREVIEW_ROBOTS_HEADER);
  }
  return response;
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico).*)",
};
