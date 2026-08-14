export const DEFAULT_CATEGORY_SLUG = "ai-news";

export function slugifyCategoryValue(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9ก-๙\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

  return slug || DEFAULT_CATEGORY_SLUG;
}

export function normalizeCategorySlug(value?: string | null): string {
  const slug = slugifyCategoryValue(value ?? DEFAULT_CATEGORY_SLUG);

  if (slug === "ai" || slug === "ai-news" || /^ai-\d+$/.test(slug)) {
    return DEFAULT_CATEGORY_SLUG;
  }

  return slug;
}

export function categoryNameFromSlug(slug: string): string {
  if (slug === DEFAULT_CATEGORY_SLUG) return "AI News";

  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
