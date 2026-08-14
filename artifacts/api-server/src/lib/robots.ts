const publicApiPaths = [
  "/api/articles",
  "/api/categories",
  "/api/ads",
  "/api/affiliates",
];

const privateApiPaths = [
  "/api/articles/check",
  "/api/articles/stats",
];

export function renderRobotsTxt(baseUrl: string): string {
  return [
    "User-agent: *",
    "Allow: /",
    ...publicApiPaths.map((path) => `Allow: ${path}`),
    "Disallow: /admin",
    "Disallow: /api",
    ...privateApiPaths.map((path) => `Disallow: ${path}`),
    "",
    `Sitemap: ${baseUrl}/sitemap.xml`,
    `Sitemap: ${baseUrl}/news-sitemap.xml`,
    "",
  ].join("\n");
}
