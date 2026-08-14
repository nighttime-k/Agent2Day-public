import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequireAdmin, isAllowedAdminToken, type AuthenticatedRequest } from "./admin-auth";
import { type Response } from "express";
import { type DecodedIdToken } from "firebase-admin/auth";

function token(claims: Record<string, unknown>): DecodedIdToken {
  return {
    aud: "test-project",
    auth_time: 0,
    exp: 0,
    firebase: { identities: {}, sign_in_provider: "password" },
    iat: 0,
    iss: "https://securetoken.google.com/test-project",
    sub: "uid-1",
    uid: "uid-1",
    ...claims,
  } as DecodedIdToken;
}

function createRequest(authHeader?: string, extraHeaders: Record<string, string | undefined> = {}): AuthenticatedRequest {
  const headers = new Map<string, string | undefined>([
    ["authorization", authHeader],
    ...Object.entries(extraHeaders).map(([key, value]) => [key.toLowerCase(), value] as const),
  ]);

  return {
    header(name: string) {
      return headers.get(name.toLowerCase());
    },
  } as AuthenticatedRequest;
}

function createResponse() {
  const result = {
    statusCode: 200,
    body: undefined as unknown,
  };

  const res = {
    status(code: number) {
      result.statusCode = code;
      return res;
    },
    json(body: unknown) {
      result.body = body;
      return res;
    },
  } as Response;

  return { res, result };
}

test("isAllowedAdminToken accepts admin custom claims", () => {
  assert.equal(isAllowedAdminToken(token({ admin: true })), true);
  assert.equal(isAllowedAdminToken(token({ role: "admin" })), true);
  assert.equal(isAllowedAdminToken(token({ roles: ["editor", "admin"] })), true);
  assert.equal(isAllowedAdminToken(token({ roles: "editor,admin" })), true);
});

test("isAllowedAdminToken accepts configured admin emails", () => {
  assert.equal(isAllowedAdminToken(token({ email: "Admin@Example.com" }), new Set(["admin@example.com"])), true);
  assert.equal(isAllowedAdminToken(token({ email: "writer@example.com" }), new Set(["admin@example.com"])), false);
});

test("requireAdmin returns 401 without a bearer token", async () => {
  const { res, result } = createResponse();
  let nextCalled = false;
  const middleware = createRequireAdmin({ verifyIdToken: async () => token({ admin: true }) });

  await middleware(createRequest(), res, () => {
    nextCalled = true;
  });

  assert.equal(result.statusCode, 401);
  assert.deepEqual(result.body, { error: "Missing Firebase ID token" });
  assert.equal(nextCalled, false);
});

test("requireAdmin returns 401 for invalid tokens", async () => {
  const { res, result } = createResponse();
  let nextCalled = false;
  const middleware = createRequireAdmin({
    verifyIdToken: async () => {
      throw new Error("invalid");
    },
    warn: () => undefined,
  });

  await middleware(createRequest("Bearer bad-token"), res, () => {
    nextCalled = true;
  });

  assert.equal(result.statusCode, 401);
  assert.deepEqual(result.body, { error: "Invalid Firebase ID token" });
  assert.equal(nextCalled, false);
});

test("requireAdmin returns 403 for authenticated non-admin users", async () => {
  const { res, result } = createResponse();
  let nextCalled = false;
  const middleware = createRequireAdmin({ verifyIdToken: async () => token({ email: "user@example.com" }) });

  await middleware(createRequest("Bearer user-token"), res, () => {
    nextCalled = true;
  });

  assert.equal(result.statusCode, 403);
  assert.deepEqual(result.body, { error: "Admin role required" });
  assert.equal(nextCalled, false);
});

test("requireAdmin calls next for admin users", async () => {
  const { res, result } = createResponse();
  let nextCalled = false;
  const req = createRequest("Bearer admin-token");
  const middleware = createRequireAdmin({ verifyIdToken: async () => token({ admin: true }) });

  await middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(result.statusCode, 200);
  assert.equal(result.body, undefined);
  assert.equal(nextCalled, true);
  assert.equal(req.firebaseUser?.admin, true);
});

test("requireAdmin accepts Firebase Hosting forwarded authorization header", async () => {
  const { res, result } = createResponse();
  let verifiedToken = "";
  let nextCalled = false;
  const req = createRequest(undefined, { "x-forwarded-authorization": "Bearer forwarded-token" });
  const middleware = createRequireAdmin({
    verifyIdToken: async (idToken) => {
      verifiedToken = idToken;
      return token({ admin: true });
    },
  });

  await middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(result.statusCode, 200);
  assert.equal(result.body, undefined);
  assert.equal(nextCalled, true);
  assert.equal(verifiedToken, "forwarded-token");
});
