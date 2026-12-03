import { el } from "../lib/util.js";
import { MARK } from "./mark-paths.js";

/**
 * Draws the ISBF-One mark as two figures (dot, stem, band, blade, crescent each) so the parts
 * can be animated separately. With `anchors`, the dots become director anchors and are hidden:
 * the travelling motif dots are drawn in their place.
 */
export function fillMark(svgEl, anchors) {
  svgEl.replaceChildren();
  const all = el("g", { class: "mk-all" }, svgEl);
  for (const [k, cls] of [
    ["A", "mk-a"],
    ["B", "mk-b"],
  ]) {
    const g = el("g", { class: `mk-fig ${cls}` }, all);
    for (const p of ["stem", "band", "blade", "cres"]) {
      el("path", { class: `mk-${p}`, d: MARK[k][p] }, g);
    }
    const dot = el(
      "path",
      { class: anchors ? "mk-dot" : "mk-dot-solid", d: MARK[k].dot },
      g
    );
    if (anchors) {
      dot.setAttribute("data-dot", k === "A" ? "a" : "b");
      dot.setAttribute("data-c", "paper");
    }
  }
}
