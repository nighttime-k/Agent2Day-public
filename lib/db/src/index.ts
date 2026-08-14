import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import {
  FieldValue,
  type CollectionReference,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  getFirestore,
  type OrderByDirection,
  type Query,
  type WhereFilterOp,
} from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface FirebaseConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
}

type QuerySource = CollectionReference | Query;
type QueryConstraint = (source: QuerySource) => Query;

interface CompatDocumentSnapshot {
  id: string;
  exists(): boolean;
  data(): DocumentData | undefined;
}

function findFirebaseConfig(): FirebaseConfigFile {
  const possiblePaths = [
    path.join(process.cwd(), "firebase-applet-config.json"),
    path.join(process.cwd(), "../../firebase-applet-config.json"),
    path.join(process.cwd(), "../firebase-applet-config.json"),
    path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../firebase-applet-config.json"),
  ];

  for (const configPath of possiblePaths) {
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, "utf8"));
    }
  }

  return {};
}

function parseServiceAccount() {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!rawJson) return null;

  const serviceAccount = JSON.parse(rawJson);
  if (typeof serviceAccount.private_key === "string") {
    serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, "\n");
  }

  return serviceAccount;
}

function getProjectId(config: FirebaseConfigFile): string | undefined {
  return process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || config.projectId;
}

function ensureFirebaseAdminApp() {
  if (getApps().length > 0) return getApps()[0];

  const config = findFirebaseConfig();
  const serviceAccount = parseServiceAccount();

  return initializeApp({
    credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
    projectId: getProjectId(config),
  });
}

const firebaseConfig = findFirebaseConfig();
const app = ensureFirebaseAdminApp();

export const db: Firestore = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

function getStorageBucket() {
  const bucketName =
    process.env.FIREBASE_STORAGE_BUCKET ||
    firebaseConfig.storageBucket;
  if (!bucketName) throw new Error("Firebase Storage bucket not configured. Set FIREBASE_STORAGE_BUCKET env or storageBucket in firebase-applet-config.json");
  return getStorage(app).bucket(bucketName);
}

/**
 * Upload a base64 DataURL or pass-through an HTTPS URL to Firebase Storage.
 * Returns a public HTTPS URL, or null if the upload fails.
 *
 * @param dataUrlOrHttpsUrl - base64 DataURL (data:image/png;base64,...) or HTTPS URL
 * @param destinationPath   - Storage path, e.g. "articles/images/abc123.png"
 */
export async function uploadMediaToStorage(
  dataUrlOrHttpsUrl: string,
  destinationPath: string,
): Promise<string | null> {
  if (!dataUrlOrHttpsUrl) return null;

  // Already an HTTPS URL (e.g. from OpenAI DALL-E) — return as-is
  if (dataUrlOrHttpsUrl.startsWith("http://") || dataUrlOrHttpsUrl.startsWith("https://")) {
    return dataUrlOrHttpsUrl;
  }

  // Parse base64 DataURL
  const match = dataUrlOrHttpsUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;

  const [, mimeType, base64Data] = match;
  const buffer = Buffer.from(base64Data, "base64");

  try {
    const bucket = getStorageBucket();
    const file = bucket.file(destinationPath);
    await file.save(buffer, { contentType: mimeType, resumable: false });
    try {
      await file.makePublic();
      return `https://storage.googleapis.com/${bucket.name}/${destinationPath}`;
    } catch (makePublicErr) {
      console.warn(`file.makePublic() failed for ${destinationPath}, falling back to Firebase Storage URL format.`, makePublicErr);
      return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(destinationPath)}?alt=media`;
    }
  } catch (err) {
    console.error("Upload media to storage failed:", err);
    return null;
  }
}

export function collection(firestore: Firestore, collectionPath: string): CollectionReference {
  return firestore.collection(collectionPath);
}

export function doc(collectionRef: CollectionReference): DocumentReference;
export function doc(firestore: Firestore, collectionPath: string, documentId: string): DocumentReference;
export function doc(
  source: Firestore | CollectionReference,
  collectionPath?: string,
  documentId?: string,
): DocumentReference {
  if (collectionPath !== undefined && documentId !== undefined) {
    return (source as Firestore).collection(collectionPath).doc(documentId);
  }

  return (source as CollectionReference).doc();
}

export async function getDocs(source: QuerySource) {
  return source.get();
}

export async function getDoc(documentRef: DocumentReference): Promise<CompatDocumentSnapshot> {
  const snapshot = await documentRef.get();
  return new Proxy(snapshot, {
    get(target, property, receiver) {
      if (property === "exists") {
        return () => target.exists;
      }

      return Reflect.get(target, property, receiver);
    },
  }) as unknown as CompatDocumentSnapshot;
}

export async function setDoc(documentRef: DocumentReference, data: Record<string, unknown>) {
  return documentRef.set(data);
}

export async function updateDoc(documentRef: DocumentReference, data: Record<string, unknown>) {
  return documentRef.update(data);
}

export async function deleteDoc(documentRef: DocumentReference) {
  return documentRef.delete();
}

export function query(source: QuerySource, ...constraints: QueryConstraint[]): Query {
  return constraints.reduce<QuerySource>((current, constraint) => constraint(current), source) as Query;
}

export function orderBy(fieldPath: string, direction?: OrderByDirection): QueryConstraint {
  return (source) => source.orderBy(fieldPath, direction);
}

export function where(fieldPath: string, opStr: WhereFilterOp, value: unknown): QueryConstraint {
  return (source) => source.where(fieldPath, opStr, value);
}

export function limit(limitValue: number): QueryConstraint {
  return (source) => source.limit(limitValue);
}

export function increment(value: number): FieldValue {
  return FieldValue.increment(value);
}
