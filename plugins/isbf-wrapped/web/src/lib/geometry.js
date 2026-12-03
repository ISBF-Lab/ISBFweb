import { lerp } from "./util.js";

/** Point on a circle; 0° is 12 o'clock and angles run clockwise. */
export function arcPt(cx, cy, r, deg) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

/** Annular sector path between radii r0 < r1 from a0 to a1 degrees. */
export function sector(cx, cy, r0, r1, a0, a1) {
  if (a1 - a0 < 0.05) {
    return "";
  }
  const big = a1 - a0 > 180 ? 1 : 0;
  const [x0, y0] = arcPt(cx, cy, r1, a0),
    [x1, y1] = arcPt(cx, cy, r1, a1);
  const [x2, y2] = arcPt(cx, cy, r0, a1),
    [x3, y3] = arcPt(cx, cy, r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${big} 0 ${x3} ${y3}Z`;
}

/** Splits the cubic A→B (controls c1, c2) at t; returns path strings for both halves. */
export function splitCubic(A, c1, c2, B, t) {
  const L = (a, b) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const p01 = L(A, c1),
    p12 = L(c1, c2),
    p23 = L(c2, B),
    p012 = L(p01, p12),
    p123 = L(p12, p23),
    m = L(p012, p123);
  return {
    first: `M${A}C${p01} ${p012} ${m}`,
    rest: `M${m}C${p123} ${p23} ${B}`,
    mid: m,
  };
}

/** Catmull-Rom points → smooth cubic path. */
export function smoothPath(pts) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)],
      p1 = pts[i],
      p2 = pts[i + 1],
      p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${p2[0]} ${p2[1]}`;
  }
  return d;
}
