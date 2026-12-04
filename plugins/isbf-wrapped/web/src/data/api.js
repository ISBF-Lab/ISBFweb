import { normalizeCommunity, normalizeMe } from "./contract.js";

/** The page lives at /wrapped/<year>; everything it fetches is same-origin. */
export const YEAR =
  (location.pathname.match(/\/wrapped\/(\d{4})/) || [])[1] || "2026";
const base = `/wrapped/${YEAR}`;
const params = new URLSearchParams(location.search);

export class ApiError extends Error {
  constructor(kind, status, retryAfter = null) {
    super(kind);
    this.kind = kind;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

/* In `vite dev` the page reads the fixtures unless ?live=1 is given (then the Vite proxy
   forwards to a running Discourse). Production builds drop this branch entirely. */
const useFixtures = import.meta.env.DEV && params.get("live") !== "1";

async function fixtureCommunity() {
  const which = params.get("fixture") || "one";
  if (which === "fail") {
    throw new ApiError("error", 503);
  }
  const mod =
    which === "open"
      ? await import("../../fixtures/community.open.json")
      : which === "launch"
        ? await import("../../fixtures/community.launch.json")
        : await import("../../fixtures/community.one.json");
  return structuredClone(mod.default);
}
async function fixtureMe() {
  const which = params.get("me") || "ok";
  await new Promise((r) => setTimeout(r, 900));
  if (which === "error") {
    throw new ApiError("error", 500);
  }
  if (which === "rate") {
    throw new ApiError("rate", 429, 30);
  }
  const mod =
    which === "empty"
      ? await import("../../fixtures/me.empty.json")
      : which === "light"
        ? await import("../../fixtures/me.light.json")
        : await import("../../fixtures/me.ok.json");
  return structuredClone(mod.default);
}

export async function loadCommunity() {
  const json = useFixtures
    ? await fixtureCommunity()
    : await getJson(`${base}/community.json`);
  return normalizeCommunity(json);
}

/** Computes the viewer's own numbers. Called only after the viewer taps the reveal button. */
export async function reveal() {
  if (useFixtures) {
    return normalizeMe(await fixtureMe());
  }
  const token = await csrf();
  const res = await fetch(`${base}/me.json`, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      "X-CSRF-Token": token,
      "X-Requested-With": "XMLHttpRequest",
    },
  });
  if (res.status === 429) {
    throw new ApiError(
      "rate",
      429,
      Number(res.headers.get("Retry-After")) || null
    );
  }
  if (res.status === 403) {
    throw new ApiError("signed-out", 403);
  }
  if (!res.ok) {
    throw new ApiError("error", res.status);
  }
  return normalizeMe(await res.json());
}

async function getJson(url) {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  if (res.status === 403) {
    throw new ApiError("signed-out", 403);
  }
  if (!res.ok) {
    throw new ApiError("error", res.status);
  }
  return res.json();
}

async function csrf() {
  const res = await fetch("/session/csrf.json", {
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
  });
  if (!res.ok) {
    throw new ApiError("error", res.status);
  }
  const json = await res.json();
  return json.csrf;
}
