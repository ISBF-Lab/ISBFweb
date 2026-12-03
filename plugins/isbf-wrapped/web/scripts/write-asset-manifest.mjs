// Writes web/asset-manifest.json: the only files Rails will serve (lib/isbf_wrapped/assets.rb).
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const STATIC =
  /^static\/[a-zA-Z0-9][a-zA-Z0-9_.-]*-[a-zA-Z0-9_-]{8,}\.[a-z0-9]+$/;
const NGINX_FONT_RULE =
  /(fonts|assets|plugins|uploads)\/.*\.(eot|ttf|woff2?|ico|otf)$/;
const manifest = {};

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(path);
      continue;
    }
    const key = relative(dist, path).split("\\").join("/");
    if (key !== "index.html" && !STATIC.test(key)) {
      throw new Error(`unexpected build file ${key}`);
    }
    if (NGINX_FONT_RULE.test(`wrapped/${key}`)) {
      throw new Error(`${key} would be intercepted by the NGINX font rule`);
    }
    manifest[key] = {
      file: `dist/${key}`,
      sha256: createHash("sha256")
        .update(await readFile(path))
        .digest("hex"),
    };
  }
}

await walk(dist);
const sorted = Object.fromEntries(
  Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b))
);
await writeFile(
  join(root, "asset-manifest.json"),
  JSON.stringify(sorted, null, 2) + "\n"
);
// eslint-disable-next-line no-console
console.log(`asset-manifest.json: ${Object.keys(sorted).length} files`);
