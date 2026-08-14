import { type RequestHandler } from "express";

const firebaseConnectSrc = [
  "https://*.googleapis.com",
  "https://*.firebaseio.com",
  "https://*.firebaseapp.com",
  "https://securetoken.googleapis.com",
  "https://identitytoolkit.googleapis.com",
  "https://firestore.googleapis.com",
  "https://storage.googleapis.com",
].join(" ");

const isDev = process.env.NODE_ENV !== "production";

const cspSourcesFromEnv = (name: string): string => {
  return (process.env[name] ?? "")
    .split(/[\s,]+/)
    .map((source) => source.trim())
    .filter(Boolean)
    .join(" ");
};

const adScriptSrc = cspSourcesFromEnv("AD_SCRIPT_SRC");
const adFrameSrc = cspSourcesFromEnv("AD_FRAME_SRC");
const adConnectSrc = cspSourcesFromEnv("AD_CONNECT_SRC");

const directive = (...parts: string[]): string => parts.filter(Boolean).join(" ");

// In development, Vite needs:
//   - 'unsafe-inline' + 'unsafe-eval' in script-src (React Fast Refresh preamble)
//   - ws://localhost:* in connect-src (Vite HMR WebSocket)
const devCspDirectives = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  directive("frame-src 'self' https://*.firebaseapp.com https://*.google.com", adFrameSrc),
  directive(
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://*.firebaseapp.com https://www.googletagmanager.com",
    adScriptSrc,
  ),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' blob: https:",
  directive(
    `connect-src 'self' ws://localhost:* wss://localhost:* ${firebaseConnectSrc} https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com`,
    adConnectSrc,
  ),
  "form-action 'self'",
];

const prodCspDirectives = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  directive("frame-src 'self' https://*.firebaseapp.com https://*.google.com", adFrameSrc),
  directive(
    "script-src 'self' 'unsafe-inline' https://apis.google.com https://*.firebaseapp.com https://www.googletagmanager.com",
    adScriptSrc,
  ),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' blob: https:",
  directive(
    `connect-src 'self' ${firebaseConnectSrc} https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com`,
    adConnectSrc,
  ),
  "form-action 'self'",
  "upgrade-insecure-requests",
];

export const securityHeaders: RequestHandler = (_req, res, next) => {
  const csp = isDev ? devCspDirectives : prodCspDirectives;
  res.setHeader("Content-Security-Policy", csp.join("; "));
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");

  if (!isDev) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  next();
};
