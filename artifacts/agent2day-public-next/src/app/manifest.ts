import type { MetadataRoute } from "next";

import { DEFAULT_DESCRIPTION, DEFAULT_LANGUAGE, SITE_NAME } from "../lib/config/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} - ข่าวสาร AI และเทคโนโลยี`,
    short_name: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    start_url: "/",
    display: "standalone",
    background_color: "#f2f4f5",
    theme_color: "#082c63",
    lang: DEFAULT_LANGUAGE,
    icons: [{ src: "/logo.png", sizes: "142x138", type: "image/png" }],
  };
}
