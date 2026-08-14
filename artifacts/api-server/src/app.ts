import express, {
  type Express,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import router from "./routes";
import seoRouter from "./routes/seo";
import { logger } from "./lib/logger";
import { securityHeaders } from "./lib/security-headers";

const app: Express = express();

app.set("trust proxy", 1);

function isUserAgentVariantHtmlPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/deep-dive" ||
    pathname.startsWith("/deep-dive/") ||
    pathname.startsWith("/article/")
  );
}

function isAdminHtmlPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

app.use((req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD") {
    if (isUserAgentVariantHtmlPath(req.path)) {
      res.vary("User-Agent");
      res.setHeader("Cache-Control", "no-cache, no-store");
    } else if (isAdminHtmlPath(req.path)) {
      res.setHeader("Cache-Control", "no-cache, no-store");
    }
  }
  next();
});

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(securityHeaders);
const ALLOWED_ORIGINS: string[] = [
  ...(process.env.APP_URL ? [process.env.APP_URL.replace(/\/$/, "")] : []),
  ...(process.env.FIREBASE_PROJECT_ID
    ? [
        `https://${process.env.FIREBASE_PROJECT_ID}.web.app`,
        `https://${process.env.FIREBASE_PROJECT_ID}.firebaseapp.com`
      ]
    : []),
  ...(process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean)
    : []),
  // Always allow production custom domain & localhost for dev
  "https://agent2day.thaiagentstudio.com",
  "http://localhost:5173",
  "http://localhost:3000",
  "http://localhost:4000",
];

export function parseAdditionalAllowedOrigins(rawEnv?: string): string[] {
  if (!rawEnv) return [];
  const rawList = rawEnv.split(",").map((s) => s.trim()).filter(Boolean);
  const validOrigins: string[] = [];

  for (const item of rawList) {
    try {
      const url = new URL(item);
      const isHttps = url.protocol === "https:";
      const isLocalhost =
        url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");

      if (!isHttps && !isLocalhost) continue;
      if (url.username || url.password) continue;
      if (url.pathname !== "/" && url.pathname !== "") continue;
      if (url.search || url.hash) continue;

      const normalized = url.origin;
      if (item === normalized && !validOrigins.includes(normalized)) {
        validOrigins.push(normalized);
      }
    } catch {}
  }
  return validOrigins;
}

export function isAllowedOrigin(origin?: string): boolean {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    const normalized = url.origin;
    if (origin !== normalized) return false;

    const allowed = [
      ...ALLOWED_ORIGINS,
      ...parseAdditionalAllowedOrigins(process.env.ADDITIONAL_ALLOWED_ORIGINS),
    ];
    return allowed.includes(normalized);
  } catch {
    return false;
  }
}

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && !isAllowedOrigin(origin)) {
    res.status(403).json({ error: "CORS origin rejected" });
    return;
  }
  next();
});

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || isAllowedOrigin(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

app.use(seoRouter);
app.use("/api", router);
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found" });
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, "../../th-ai-news");
const testFrontendDistPath =
  process.env.NODE_ENV === "test"
    ? process.env.P0_TEST_FRONTEND_DIST_PATH
    : undefined;
const distPath = testFrontendDistPath
  ? path.resolve(testFrontendDistPath)
  : path.join(frontendRoot, "dist/public");

const SPA_ROUTES = [
  "/",
  "/admin",
  "/admin/{*splat}",
  "/deep-dive",
  "/deep-dive/:identifier",
  "/article/:identifier",
];

function registerSpaRoutes(handler: RequestHandler): void {
  for (const route of SPA_ROUTES) {
    app.get(route, handler);
  }
}

if (process.env.ENABLE_VITE_DEV_SERVER === "true") {
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: "custom",
    root: frontendRoot,
  });
  app.use(vite.middlewares);

  const serveDevelopmentSpa = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const template = await readFile(path.join(frontendRoot, "index.html"), "utf8");
      const html = await vite.transformIndexHtml(req.originalUrl, template);
      res.status(200).type("html").send(html);
    } catch (err) {
      vite.ssrFixStacktrace(err as Error);
      next(err);
    }
  };

  registerSpaRoutes(serveDevelopmentSpa);
} else {
  app.use(express.static(distPath));

  registerSpaRoutes((_req, res) => {
    res.sendFile(path.join(distPath, "index.html"));
  });
}

app.use((_req, res) => {
  res.status(404).type("text/plain").send("Not Found");
});

export default app;
