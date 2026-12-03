import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { collectText } from "../scripts/subset-fonts.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const workspace = join(root, "..", "..", "..");
const json = async (p) => JSON.parse(await readFile(join(root, p), "utf8"));
const exists = (p) =>
  access(p).then(
    () => true,
    () => false
  );

test("release almanac: sorted dates inside the 2026 window, every entry sourced", async () => {
  const rel = await json("content/2026/releases.json");
  assert.equal(rel.version, 1);
  const dates = rel.items.map((r) => r.date);
  assert.deepEqual(dates, [...dates].sort());
  assert.equal(new Set(dates).size, dates.length);
  for (const r of rel.items) {
    assert.match(r.date, /^2026-(1[0-2])-\d{2}$/);
    assert.ok(r.items.length > 0);
    for (const it of r.items) {
      assert.ok(it.title && it.source, `${r.date} needs a title and a source`);
      if (
        (await exists(join(workspace, "docs"))) &&
        (await exists(join(workspace, "source")))
      ) {
        assert.ok(
          await exists(join(workspace, it.source)),
          `missing source ${it.source}`
        );
      }
    }
  }
});

test("the subset font covers the current copy (rerun `pnpm fonts` after copy changes)", async () => {
  const prov = await json("src/fonts/provenance.json");
  const chars = await collectText();
  assert.equal(
    prov["noto-sans-sc-wrapped.woff2"].characters_sha256,
    createHash("sha256").update(chars).digest("hex")
  );
});

test("asset manifest matches what Rails will serve", async (t) => {
  if (!(await exists(join(root, "asset-manifest.json")))) {
    return t.skip("run `pnpm build` first");
  }
  const manifest = await json("asset-manifest.json");
  const STATIC =
    /^static\/[a-zA-Z0-9][a-zA-Z0-9_.-]*-[a-zA-Z0-9_-]{8,}\.[a-z0-9]+$/;
  const NGINX_FONT_RULE =
    /(fonts|assets|plugins|uploads)\/.*\.(eot|ttf|woff2?|ico|otf)$/;
  assert.ok(manifest["index.html"]);
  for (const [key, entry] of Object.entries(manifest)) {
    assert.ok(key === "index.html" || STATIC.test(key), key);
    assert.doesNotMatch(`wrapped/${key}`, NGINX_FONT_RULE);
    assert.equal(entry.file, `dist/${key}`);
    const sha = createHash("sha256")
      .update(await readFile(join(root, entry.file)))
      .digest("hex");
    assert.equal(
      sha,
      entry.sha256,
      `${key} changed after the manifest was written`
    );
  }
  const html = await readFile(join(root, "dist/index.html"), "utf8");
  assert.doesNotMatch(
    html,
    /<script(?![^>]*\bsrc=)[^>]*>/,
    "inline scripts break the page CSP"
  );
  assert.doesNotMatch(
    html,
    /\sstyle="/,
    "inline style attributes break the page CSP"
  );
  const js = Object.keys(manifest).filter((k) => k.endsWith(".js"));
  for (const k of js) {
    assert.doesNotMatch(
      await readFile(join(root, manifest[k].file), "utf8"),
      /campus-events/,
      "fixtures leaked into the production bundle"
    );
  }
});
