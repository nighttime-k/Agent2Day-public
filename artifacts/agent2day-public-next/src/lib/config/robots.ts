import type { Metadata } from "next";

import type { SiteConfig } from "./site";
import { siteConfig } from "./site";

export function isProductionPublicWeb(config: SiteConfig = siteConfig): boolean {
  return (
    config.deploymentEnvironment === "production" &&
    config.publicWebIndexingEnabled &&
    config.publicWebOrigin.origin === config.canonicalSiteUrl.origin
  );
}

export function getRobotsPolicy(config: SiteConfig = siteConfig): NonNullable<Metadata["robots"]> {
  if (isProductionPublicWeb(config)) {
    return { index: true, follow: true };
  }

  return {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  };
}

export function shouldSubmitSitemap(config: SiteConfig = siteConfig): boolean {
  return isProductionPublicWeb(config);
}
