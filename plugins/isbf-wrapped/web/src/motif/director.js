import { $, $$, clamp, inOut, lerp } from "../lib/util.js";
import { rm } from "../state.js";

/*
 * The two motif dots and the iris live in one fixed SVG layer. Each chapter marks where the
 * dots should be with invisible anchors ([data-dot="a|b"], optional data-c colour and data-o
 * weight). While a chapter is pinned the dots sit on its anchors; between chapters they travel
 * along a bent path from one chapter's anchors to the next, so the same two objects carry the
 * story instead of each chapter drawing its own.
 */

export const DIR = { scale: 1 };
const COL = {
  paper: [244, 244, 237],
  sky: [134, 195, 245],
  sun: [242, 181, 92],
  ink: [16, 16, 16],
  deep: [7, 7, 7],
};
let sections = [],
  veiled = null,
  lastGround = "";
const motif = $("#motif"),
  irisEl = $("#iris"),
  dots = { a: $("#mdA"), b: $("#mdB") };

export const refreshSections = () => {
  sections = $$("main > .ch:not([hidden])");
};
let boxW = 0,
  boxH = 0;
export function sizeMotif() {
  const w = motif.clientWidth,
    h = motif.clientHeight;
  if (w === boxW && h === boxH) {
    return;
  }
  boxW = w;
  boxH = h;
  motif.setAttribute("viewBox", `0 0 ${w} ${h}`);
}

function pick(sec, k) {
  if (!sec) {
    return null;
  }
  let wx = 0,
    wy = 0,
    wr = 0,
    wc = [0, 0, 0],
    w = 0,
    om = 0;
  for (const n of sec.querySelectorAll(`[data-dot="${k}"]`)) {
    const o = n.hasAttribute("data-o")
      ? parseFloat(n.getAttribute("data-o"))
      : 1;
    if (!(o > 0.001)) {
      continue;
    }
    const b = n.getBoundingClientRect();
    if (b.width === 0 && b.height === 0) {
      continue;
    }
    const c = COL[n.dataset.c || "paper"];
    wx += (b.left + b.width / 2) * o;
    wy += (b.top + b.height / 2) * o;
    wr += (Math.max(b.width, b.height) / 2) * o;
    wc = wc.map((v, i) => v + c[i] * o);
    w += o;
    om = Math.max(om, o);
  }
  return w
    ? { x: wx / w, y: wy / w, r: wr / w, c: wc.map((v) => v / w), o: om }
    : null;
}

function mix(f, t, e, bend) {
  if (!f && !t) {
    return null;
  }
  if (!f) {
    return { ...t, o: t.o * e };
  }
  if (!t) {
    return { ...f, o: f.o * (1 - e) };
  }
  const dx = t.x - f.x,
    dy = t.y - f.y,
    dd = Math.hypot(dx, dy) || 1,
    k = Math.sin(Math.PI * e) * dd * bend;
  return {
    x: lerp(f.x, t.x, e) - (dy / dd) * k,
    y: lerp(f.y, t.y, e) + (dx / dd) * k,
    r: lerp(f.r, t.r, e),
    c: f.c.map((v, i) => lerp(v, t.c[i], e)),
    o: lerp(f.o, t.o, e),
  };
}

function paint(n, s) {
  if (!s || s.o <= 0.001) {
    n.setAttribute("opacity", 0);
    return;
  }
  n.setAttribute("cx", s.x.toFixed(1));
  n.setAttribute("cy", s.y.toFixed(1));
  n.setAttribute("r", Math.max(0, s.r * DIR.scale).toFixed(2));
  n.setAttribute("fill", `rgb(${s.c.map(Math.round).join(",")})`);
  n.setAttribute("opacity", s.o.toFixed(3));
}

export function tick() {
  if (!sections.length) {
    return;
  }
  sizeMotif();
  const vw = boxW,
    vh = innerHeight,
    RM = rm();
  let hold = null,
    from = null,
    to = null,
    t = 0;
  for (let i = 0; i < sections.length; i++) {
    const b = sections[i].getBoundingClientRect();
    if (b.bottom - vh >= -0.5) {
      if (b.top <= 0.5 || i === 0) {
        hold = sections[i];
      } else {
        from = sections[i - 1];
        to = sections[i];
        t = clamp(1 - b.top / vh);
      }
      break;
    }
  }
  if (!hold && !from) {
    hold = sections[sections.length - 1];
  }
  let A,
    B,
    cur,
    iris = null;
  if (hold) {
    A = pick(hold, "a");
    B = pick(hold, "b");
    cur = hold;
  } else {
    const e = RM ? (t < 0.5 ? 0 : 1) : inOut(t);
    A = mix(pick(from, "a"), pick(to, "a"), e, 0.2);
    B = mix(pick(from, "b"), pick(to, "b"), e, -0.2);
    cur = t < 0.5 ? from : to;
    if (to.dataset.iris && !RM && t < 0.999) {
      iris = { c: COL[to.dataset.iris], t, el: to };
    }
  }
  paint(dots.a, A);
  paint(dots.b, B);
  if (iris) {
    const cx = A ? A.x : vw / 2,
      cy = A ? A.y : vh / 2;
    const R = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy)) * 1.02;
    irisEl.setAttribute("cx", cx);
    irisEl.setAttribute("cy", cy);
    irisEl.setAttribute("r", (inOut(iris.t) * R).toFixed(1));
    irisEl.setAttribute("fill", `rgb(${iris.c.join(",")})`);
    irisEl.setAttribute("opacity", 1);
    if (veiled !== iris.el) {
      veiled && veiled.classList.remove("veiled");
      veiled = iris.el;
      veiled.classList.add("veiled");
    }
  } else {
    irisEl.setAttribute("opacity", 0);
    if (veiled) {
      veiled.classList.remove("veiled");
      veiled = null;
    }
  }
  const ground = cur.dataset.ground === "deep" ? "ink" : cur.dataset.ground;
  if (ground !== lastGround) {
    document.body.dataset.ground = ground;
    lastGround = ground;
  }
  const max = document.documentElement.scrollHeight - vh;
  $("#progress").style.transform =
    `scaleX(${max > 0 ? clamp(scrollY / max) : 0})`;
}
