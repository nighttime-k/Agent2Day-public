import type { Metadata } from "next";

import {
  CANONICAL_SITE_URL,
  DEFAULT_DESCRIPTION,
  DEFAULT_LANGUAGE,
  DEFAULT_LOCALE,
  SITE_NAME,
} from "../config/site";
import { getRobotsPolicy } from "../config/robots";

export function withSiteName(title: string): string {
  const clean = title.trim().replace(new RegExp(`(?:\\s*\\|\\s*${SITE_NAME})+$`, "iu"), "");
  return clean && clean !== SITE_NAME ? `${clean} | ${SITE_NAME}` : SITE_NAME;
}

export function buildSiteMetadata(): Metadata {
  return {
    metadataBase: new URL(CANONICAL_SITE_URL),
    title: {
      default: SITE_NAME,
      template: `%s | ${SITE_NAME}`,
    },
    description: DEFAULT_DESCRIPTION,
    applicationName: SITE_NAME,
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
      apple: [{ url: "/logo.png" }],
    },
    robots: getRobotsPolicy(),
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: SITE_NAME,
      description: DEFAULT_DESCRIPTION,
      locale: DEFAULT_LOCALE,
      url: CANONICAL_SITE_URL,
      images: [{ url: "/logo.png", alt: SITE_NAME }],
    },
    twitter: {
      card: "summary_large_image",
      title: SITE_NAME,
      description: DEFAULT_DESCRIPTION,
      images: ["/logo.png"],
    },
    alternates: {
      languages: { [DEFAULT_LANGUAGE]: "/" },
    },
  };
}
