// Builds src/fonts/noto-sans-sc-wrapped.woff2: Noto Sans SC (OFL) cut to the Han and CJK
// punctuation the page can show. Text that comes from the forum at runtime (category names)
// is covered by content/2026/font-extra.txt; anything else falls back to the system CJK face.
// Source: .font-src/NotoSansSC-VF.ttf, verified by SHA-256 (download command below).
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";

const root = fileURLToPath(new URL("..", import.meta.url));
const SOURCE = {
  file: ".font-src/NotoSansSC-VF.ttf",
  url: "https://github.com/google/fonts/raw/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf",
  sha256: "a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da",
};
const range = (a, b) => `${String.fromCodePoint(a)}-${String.fromCodePoint(b)}`;
const CJK = new RegExp(
  `[${range(0x3000, 0x303f)}${range(0x3400, 0x4dbf)}${range(0x4e00, 0x9fff)}${range(0xff00, 0xffef)}${String.fromCodePoint(0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2026, 0xb7)}]`,
  "gu"
);

async function files(dir, ext) {
  const out = [];
  for (const e of await readdir(join(root, dir), { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...(await files(p, ext)));
    } else if (ext.some((x) => e.name.endsWith(x))) {
      out.push(p);
    }
  }
  return out;
}

export async function collectText() {
  const sources = [
    "index.html",
    ...(await files("src", [".js"])),
    "content/2026/releases.json",
    "content/2026/font-extra.txt",
  ];
  let text = "";
  for (const f of sources) {
    text += await readFile(join(root, f), "utf8");
  }
  return [...new Set(text.match(CJK) || [])].sort().join("");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let buf;
  try {
    buf = await readFile(join(root, SOURCE.file));
  } catch {
    throw new Error(
      `missing ${SOURCE.file}; download it with:\n  mkdir -p .font-src && curl -sSL -o ${SOURCE.file} "${SOURCE.url}"`
    );
  }
  const sha = createHash("sha256").update(buf).digest("hex");
  if (sha !== SOURCE.sha256) {
    throw new Error(
      `${SOURCE.file} sha256 ${sha} does not match ${SOURCE.sha256}`
    );
  }
  const chars = await collectText();
  const out = await subsetFont(buf, chars, { targetFormat: "woff2" });
  await writeFile(join(root, "src/fonts/noto-sans-sc-wrapped.woff2"), out);
  await writeFile(
    join(root, "src/fonts/provenance.json"),
    JSON.stringify(
      {
        "noto-sans-sc-wrapped.woff2": {
          source: SOURCE.url,
          source_sha256: SOURCE.sha256,
          license: "OFL-1.1 (OFL-NotoSansSC.txt)",
          glyphs: chars.length,
          characters_sha256: createHash("sha256").update(chars).digest("hex"),
          output_bytes: out.length,
        },
        "inter-latin-variable.woff2": {
          source:
            "external/isbf-join/web/public/fonts/inter-latin-variable.woff2",
          license: "OFL-1.1 (OFL-Inter.txt)",
        },
        gsap: {
          package: "gsap@3.13.0",
          license:
            'GreenSock Standard "No Charge" License (https://gsap.com/standard-license)',
        },
      },
      null,
      2
    ) + "\n"
  );
  // eslint-disable-next-line no-console
  console.log(
    `noto-sans-sc-wrapped.woff2: ${chars.length} characters, ${(out.length / 1024).toFixed(1)} KiB`
  );
}
