export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const NS = "http://www.w3.org/2000/svg";
export function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    n.setAttribute(k, v);
  }
  if (parent) {
    parent.appendChild(n);
  }
  return n;
}

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const pad = (n) => String(n).padStart(2, "0");
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const nf = new Intl.NumberFormat("zh-CN");
/** Formats a count; null or undefined (a suppressed value) becomes an em dash, never 0. */
export const fmt = (n) =>
  n == null || Number.isNaN(n) ? "—" : nf.format(Math.round(n));
export const pct = (share) =>
  share == null ? "—" : `${Math.round(share * 100)}%`;

/** Small deterministic PRNG so layouts are stable between renders. */
/* eslint-disable no-bitwise */
export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* eslint-enable no-bitwise */

export const inOut = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const outCubic = (t) => 1 - Math.pow(1 - t, 3);

/** Escapes text that is interpolated into HTML strings (category names come from the forum). */
export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]
  );
