import "server-only";

import {
  PublicCategoriesApiResponseSchema,
  type PublicCategoryDto,
} from "@workspace/api-zod";

import { requestPublicApi } from "./api-client";
import type { PublicDataOptions } from "./articles";

export async function getPublicCategories(
  options: PublicDataOptions = {},
): Promise<PublicCategoryDto[]> {
  return requestPublicApi({
    path: "/api/categories",
    operation: "getPublicCategories",
    schema: PublicCategoriesApiResponseSchema,
    signal: options.signal,
    baseUrl: options.baseUrl,
    fetchImpl: options.fetchImpl,
    timeoutMs: options.timeoutMs,
  });
}
