import { type NextFunction, type Request, type Response } from "express";
import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { logger } from "./logger";

interface FirebaseConfigFile {
  projectId?: string;
}

export interface AuthenticatedRequest extends Request {
  firebaseUser?: DecodedIdToken;
}

type VerifyIdToken = (token: string) => Promise<DecodedIdToken>;

interface AdminAuthDependencies {
  verifyIdToken?: VerifyIdToken;
  getAllowedAdminEmails?: () => Set<string>;
  warn?: (payload: unknown, message: string) => void;
}

function findFirebaseConfig(): FirebaseConfigFile {
  const possiblePaths = [
    path.join(process.cwd(), "firebase-applet-config.json"),
    path.join(process.cwd(), "../../firebase-applet-config.json"),
    path.join(process.cwd(), "../firebase-applet-config.json"),
    path.dirname(fileURLToPath(import.meta.url)) + "/../../../firebase-applet-config.json",
  ];

  for (const configPath of possiblePaths) {
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, "utf8"));
    }
  }

  return {};
}

function getProjectId(): string | undefined {
  return process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || findFirebaseConfig().projectId;
}

function parseServiceAccount() {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!rawJson) return null;
  return JSON.parse(rawJson);
}

function ensureFirebaseAdminApp() {
  if (getApps().length > 0) return;

  const projectId = getProjectId();
  const serviceAccount = parseServiceAccount();

  initializeApp({
    credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
    projectId,
  });
}

function verifyFirebaseIdToken(token: string): Promise<DecodedIdToken> {
  ensureFirebaseAdminApp();
  return getAuth().verifyIdToken(token, true);
}

function getBearerToken(req: Request): string | null {
  const authHeader =
    req.header("authorization") ??
    req.header("x-forwarded-authorization") ??
    req.header("x-serverless-authorization") ??
    "";
  const [scheme, token] = authHeader.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return null;
  return token;
}

function getAllowedAdminEmailsFromEnv(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

function hasAdminRole(decodedToken: DecodedIdToken): boolean {
  const roles = decodedToken.roles;
  return (
    decodedToken.admin === true ||
    decodedToken.role === "admin" ||
    (Array.isArray(roles) && roles.includes("admin")) ||
    (typeof roles === "string" && roles.split(",").map((role) => role.trim()).includes("admin"))
  );
}

export function isAllowedAdminToken(
  decodedToken: DecodedIdToken,
  allowedAdminEmails = getAllowedAdminEmailsFromEnv(),
): boolean {
  if (hasAdminRole(decodedToken)) return true;

  const email = decodedToken.email?.toLowerCase();
  return Boolean(email && allowedAdminEmails.has(email));
}

export function createRequireFirebaseUser(deps: AdminAuthDependencies = {}) {
  const verifyIdToken = deps.verifyIdToken ?? verifyFirebaseIdToken;
  const warn = deps.warn ?? ((payload, message) => logger.warn(payload, message));

  return async function requireFirebaseUser(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ error: "Missing Firebase ID token" });
      return;
    }

    try {
      req.firebaseUser = await verifyIdToken(token);
      next();
    } catch (err) {
      warn({ err }, "Failed to verify Firebase ID token");
      res.status(401).json({ error: "Invalid Firebase ID token" });
    }
  };
}

export function createRequireAdmin(deps: AdminAuthDependencies = {}) {
  const requireFirebaseUser = createRequireFirebaseUser(deps);
  const getAllowedAdminEmails = deps.getAllowedAdminEmails ?? getAllowedAdminEmailsFromEnv;

  return async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    await requireFirebaseUser(req, res, () => {
      if (!req.firebaseUser || !isAllowedAdminToken(req.firebaseUser, getAllowedAdminEmails())) {
        res.status(403).json({ error: "Admin role required" });
        return;
      }

      next();
    });
  };
}

export const requireFirebaseUser = createRequireFirebaseUser();
export const requireAdmin = createRequireAdmin();

export async function isAdminRequest(req: Request): Promise<boolean> {
  const token = getBearerToken(req);
  if (!token) return false;
  try {
    const decoded = await verifyFirebaseIdToken(token);
    return isAllowedAdminToken(decoded);
  } catch {
    return false;
  }
}
