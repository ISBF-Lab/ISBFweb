// Serves dist/ the way the plugin does (same paths, same CSP) with fixture JSON standing in for
// the Rails endpoints, so the production build can be checked without Discourse.
//   node scripts/preview.mjs [--port 5175]
// Choose data per page load with query parameters on /wrapped/2026: ?fixture=one|open|fail&me=ok|empty|error|rate
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const port = Number(process.argv[process.argv.indexOf("--port") + 1]) || 5175;
const readManifest = async () =>
  JSON.parse(await readFile(join(root, "asset-manifest.json"), "utf8"));
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'; frame-ancestors 'none'";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

const choice = (req, key, fallback) => {
  const ref = req.headers.referer
    ? new URL(req.headers.referer).searchParams.get(key)
    : null;
  return ref || fallback;
};
const fixture = async (name) =>
  JSON.parse(await readFile(join(root, "fixtures", `${name}.json`), "utf8"));
const send = (res, status, body, headers = {}) => {
  res.writeHead(status, headers);
  res.end(body);
};

createServer(async (req, res) => {
  const url = new URL(req.url, "http://local");
  const p = url.pathname;
  try {
    const manifest = await readManifest();
    if (p === "/wrapped" || p === "/") {
      return send(res, 302, "", { Location: "/wrapped/2026" });
    }
    if (p === "/wrapped/2026" && req.method === "GET") {
      return send(
        res,
        200,
        await readFile(join(root, manifest["index.html"].file)),
        {
          "Content-Type": TYPES[".html"],
          "Content-Security-Policy": CSP,
          "Cache-Control": "no-store",
        }
      );
    }
    if (p.startsWith("/wrapped/static/")) {
      const entry = manifest[p.slice("/wrapped/".length)];
      if (!entry) {
        return send(res, 404, "not found");
      }
      return send(res, 200, await readFile(join(root, entry.file)), {
        "Content-Type": TYPES[extname(p)] || "application/octet-stream",
        "Cache-Control": "private, max-age=31536000, immutable",
      });
    }
    if (p === "/wrapped/2026/community.json" && req.method === "GET") {
      const which = choice(req, "fixture", "one");
      if (which === "fail") {
        return send(res, 503, "{}", { "Content-Type": "application/json" });
      }
      return send(
        res,
        200,
        JSON.stringify(await fixture(`community.${which}`)),
        {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-cache",
        }
      );
    }
    if (p === "/session/csrf.json") {
      return send(res, 200, JSON.stringify({ csrf: "preview-token" }), {
        "Content-Type": "application/json",
      });
    }
    if (p === "/wrapped/2026/me.json") {
      if (req.method !== "POST") {
        return send(res, 404, "not found");
      }
      if (req.headers["x-csrf-token"] !== "preview-token") {
        return send(res, 403, "{}", { "Content-Type": "application/json" });
      }
      const which = choice(req, "me", "ok");
      await new Promise((r) => setTimeout(r, 600));
      if (which === "error") {
        return send(res, 500, "{}", { "Content-Type": "application/json" });
      }
      if (which === "rate") {
        return send(res, 429, "{}", {
          "Content-Type": "application/json",
          "Retry-After": "30",
        });
      }
      return send(res, 200, JSON.stringify(await fixture(`me.${which}`)), {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
      });
    }
    send(res, 404, "not found");
  } catch (err) {
    send(res, 500, String(err));
  }
}).listen(port, "127.0.0.1", () => {
  // eslint-disable-next-line no-console
  console.log(`preview on http://127.0.0.1:${port}/wrapped/2026`);
});
