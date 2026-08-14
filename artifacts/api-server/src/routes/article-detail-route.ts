import {
  collection,
  db,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from "@workspace/db";
import type {
  CollectionReference,
  DocumentReference,
  Firestore,
  Query,
  WhereFilterOp,
} from "firebase-admin/firestore";
import { isAdminRequest } from "../lib/admin-auth";
import { logger } from "../lib/logger";
import {
  createArticleDetailHandler,
  type ArticleDetailDocument,
  type ArticleDetailReads,
  type ArticleLookupSnapshot,
} from "./article-detail-handler";
import {
  createArticleDetailReadAdapter,
  type ArticleDetailReadCapability,
} from "./article-detail-read-adapter";

const articleDetailReadCapability: ArticleDetailReadCapability = {
  db,
  collection: (database, collectionPath) =>
    collection(database as Firestore, collectionPath),
  doc: (database, collectionPath, documentId) =>
    doc(database as Firestore, collectionPath, documentId),
  getDoc: (documentReference) =>
    getDoc(
      documentReference as DocumentReference,
    ) as Promise<ArticleLookupSnapshot>,
  getDocs: async (source) => {
    const snapshot = await getDocs(source as CollectionReference | Query);
    return {
      empty: snapshot.empty,
      docs: snapshot.docs as ArticleDetailDocument[],
    };
  },
  limit: (limitValue) => limit(limitValue),
  query: (source, ...constraints) =>
    query(source as CollectionReference | Query, ...(constraints as any[])),
  where: (fieldPath, operation, value) =>
    where(fieldPath, operation as WhereFilterOp, value),
};

const articleDetailReads: ArticleDetailReads = createArticleDetailReadAdapter(
  articleDetailReadCapability,
);

export function createProductionArticleDetailHandler() {
  return createArticleDetailHandler({
    reads: articleDetailReads,
    isAdminRequest,
    logError: (payload, message) => logger.error(payload, message),
  });
}
