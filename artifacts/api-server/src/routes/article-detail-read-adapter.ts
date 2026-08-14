import type {
  ArticleDetailDocument,
  ArticleDetailReads,
  ArticleLookupSnapshot,
} from "./article-detail-handler";

export type ArticleDetailQuerySnapshot = {
  empty: boolean;
  docs: ArticleDetailDocument[];
};

/**
 * The only low-level capability article-detail reads may receive.
 * Mutation functions are intentionally absent from this type and from the
 * production capability object constructed in article-detail-route.ts.
 */
export type ArticleDetailReadCapability = Readonly<{
  db: unknown;
  collection: (database: unknown, collectionPath: string) => unknown;
  doc: (
    database: unknown,
    collectionPath: string,
    documentId: string,
  ) => unknown;
  getDoc: (documentReference: unknown) => Promise<ArticleLookupSnapshot>;
  getDocs: (source: unknown) => Promise<ArticleDetailQuerySnapshot>;
  limit: (limitValue: number) => unknown;
  query: (source: unknown, ...constraints: unknown[]) => unknown;
  where: (fieldPath: string, operation: string, value: unknown) => unknown;
}>;

export function createArticleDetailReadAdapter(
  capability: ArticleDetailReadCapability,
): ArticleDetailReads {
  const articles = () => capability.collection(capability.db, "articles");
  const categories = () => capability.collection(capability.db, "categories");
  const affiliates = () =>
    capability.collection(capability.db, "affiliate_items");

  return {
    async getById(id) {
      return capability.getDoc(capability.doc(capability.db, "articles", id));
    },

    async findByCurrentSlug(slug) {
      const slugSnapshot = await capability.getDocs(
        capability.query(
          articles(),
          capability.where("slug", "==", slug),
          capability.limit(1),
        ),
      );
      if (slugSnapshot.empty) return null;

      const id = slugSnapshot.docs[0].id;
      return {
        id,
        snap: await capability.getDoc(
          capability.doc(capability.db, "articles", id),
        ),
      };
    },

    async findByHistoricalSlug(slug) {
      const historicalSlugSnapshot = await capability.getDocs(
        capability.query(
          articles(),
          capability.where("previousSlugs", "array-contains", slug),
          capability.limit(1),
        ),
      );
      if (historicalSlugSnapshot.empty) return null;

      const id = historicalSlugSnapshot.docs[0].id;
      return {
        id,
        snap: await capability.getDoc(
          capability.doc(capability.db, "articles", id),
        ),
      };
    },

    async getCategories() {
      const snapshot = await capability.getDocs(categories());
      return snapshot.docs;
    },

    async getAffiliateItems() {
      const snapshot = await capability.getDocs(affiliates());
      return snapshot.docs;
    },
  };
}
