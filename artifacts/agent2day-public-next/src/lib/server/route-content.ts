import "server-only";

import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";

import { getPublicDeepDiveBySlug, getPublicNewsArticleBySlug, type PublicArticleResolution } from "./articles";
import { PublicDataError } from "./errors";

async function canonicalArticle(
  identifier: string,
  loader: (value: string) => Promise<PublicArticleResolution>,
) {
  let resolution: PublicArticleResolution;
  try {
    resolution = await loader(identifier);
  } catch (error) {
    if (error instanceof PublicDataError) {
      if (error.category === "not_found") notFound();
      if (error.category === "wrong_content_type" && error.canonicalPath) {
        permanentRedirect(error.canonicalPath);
      }
    }
    throw error;
  }

  if (!resolution.isCanonicalIdentifier) {
    permanentRedirect(resolution.canonicalPath);
  }
  return resolution.article;
}

export const loadCanonicalNewsArticle = cache((identifier: string) =>
  canonicalArticle(identifier, getPublicNewsArticleBySlug));

export const loadCanonicalDeepDive = cache((identifier: string) =>
  canonicalArticle(identifier, getPublicDeepDiveBySlug));
