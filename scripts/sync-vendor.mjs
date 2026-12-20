#!/usr/bin/env node
// Re-downloads every vendored file at the SHA in src/vendor/.upstream-sha and
// re-applies the only two edits (header + `.js` on relative imports). Shims are
// ours and are left alone. Extra upstream paths can be passed as arguments,
// e.g. `node scripts/sync-vendor.mjs utils/views.js`.
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join, posix, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR = join(ROOT, "src", "vendor");
const SHIMS = new Set(["i18n/i18n.js", "data/databases.js", "node-sql-parser.js"]);
const HEADER = `// Vendored from drawdb-io/drawdb (AGPL-3.0). See ../UPSTREAM.md.
// Logic unchanged; the only edits are \`.js\` extensions on relative imports
// (required by Node ESM) and this header.
// @ts-nocheck
`;

async function listJs(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listJs(path)));
    else if (entry.name.endsWith(".js")) out.push(relative(VENDOR, path));
  }
  return out;
}

const sha = (await readFile(join(VENDOR, ".upstream-sha"), "utf8")).trim();
const files = [...new Set([...(await listJs(VENDOR)), ...process.argv.slice(2)])].filter((f) => !SHIMS.has(f));

for (const file of files) {
  const url = `https://raw.githubusercontent.com/drawdb-io/drawdb/${sha}/src/${file}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  const shim = posix.relative(posix.dirname(file), "node-sql-parser.js");
  const source = (await res.text())
    .replace(/(from\s+["'])(\.{1,2}\/[^"']+?)(["'])/g, (m, a, path, b) =>
      path.endsWith(".js") ? m : `${a}${path}.js${b}`,
    )
    // CommonJS package: Node ESM cannot take its named export, see the shim.
    .replace(/from\s+["']@drawdb\/node-sql-parser["']/g, `from "${shim.startsWith(".") ? shim : `./${shim}`}"`);
  await mkdir(dirname(join(VENDOR, file)), { recursive: true });
  await writeFile(join(VENDOR, file), HEADER + source, "utf8");
  console.log(`vendored ${file}`);
}
