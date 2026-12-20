import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { expect, it } from "vitest";

// Vitest smooths over CommonJS interop that plain Node ESM refuses, so load
// every vendored module in a real `node` process — that is what production runs.
it("loads every vendored module under plain Node ESM", () => {
  const dir = join(import.meta.dirname, "..", "src", "vendor");
  const urls = readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".js"))
    .map((f) => pathToFileURL(join(dir, f)).href);
  const script = `await Promise.all(${JSON.stringify(urls)}.map((u) => import(u)));`;
  expect(() => execFileSync(process.execPath, ["--input-type=module", "-e", script], { stdio: "pipe" })).not.toThrow();
  expect(urls.length).toBeGreaterThan(30);
});
