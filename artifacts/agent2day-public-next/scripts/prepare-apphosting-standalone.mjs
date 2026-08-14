import assert from "node:assert/strict";
import { access, cp, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (process.env.FIREBASE_APP_HOSTING) {
  const applicationRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
  );
  const repositoryRoot = path.resolve(applicationRoot, "..", "..");
  const standaloneRoot = path.join(applicationRoot, ".next", "standalone");
  const nestedApplicationRoot = path.join(
    standaloneRoot,
    path.relative(repositoryRoot, applicationRoot),
  );

  const expectedPaths = [
    path.join(standaloneRoot, "server.js"),
    path.join(standaloneRoot, ".next", "routes-manifest.json"),
    path.join(
      standaloneRoot,
      ".next",
      "server",
      "middleware-manifest.json",
    ),
  ];

  try {
    await Promise.all(expectedPaths.map((expectedPath) => access(expectedPath)));
  } catch {
    const entries = await readdir(nestedApplicationRoot);
    await Promise.all(
      entries.map((entry) =>
        cp(
          path.join(nestedApplicationRoot, entry),
          path.join(standaloneRoot, entry),
          { recursive: true, force: true },
        ),
      ),
    );
  }

  for (const expectedPath of expectedPaths) {
    await assert.doesNotReject(access(expectedPath));
  }

  console.log("Prepared Firebase App Hosting standalone layout.");
}
