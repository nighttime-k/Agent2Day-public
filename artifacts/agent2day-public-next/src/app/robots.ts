import type { MetadataRoute } from "next";

import { isProductionPublicWeb, shouldSubmitSitemap } from "../lib/config/robots";
import { CANONICAL_SITE_URL } from "../lib/config/site";

export default function robots(): MetadataRoute.Robots {
  if (!isProductionPublicWeb()) {
    return {
      rules: { userAgent: "*", disallow: "/" },
    };
  }

  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: shouldSubmitSitemap() ? `${CANONICAL_SITE_URL}/sitemap.xml` : undefined,
  };
}
