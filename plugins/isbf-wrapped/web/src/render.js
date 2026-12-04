import releases from "../content/2026/releases.json";
import { arcPt, sector, smoothPath, splitCubic } from "./lib/geometry.js";
import { apportion, hueClass, hueMap } from "./lib/palette.js";
import { dotPlan } from "./lib/scale.js";
import {
  $,
  $$,
  applyRatios,
  clamp,
  el,
  esc,
  fmt,
  lerp,
  outCubic,
  pad,
  pct,
  rng,
  waitLabel,
} from "./lib/util.js";
import { renderMe } from "./render-me.js";
import { isPort, rm, S, viewW } from "./state.js";

export const AST =
  '<svg viewBox="8 8 32 32" aria-hidden="true"><path d="M22 8h4v11l8-8 3 3-8 8h11v4H29l8 8-3 3-8-8v11h-4V29l-8 8-3-3 8-8H8v-4h11l-8-8 3-3 8 8Z"/></svg>';
export const field = { pts: [], p: 1, c: 0, fade: 0, ctx: null, D: 0, dpr: 1 };
export const orbState = {
  D: 0,
  unit: 1,
  cats: null,
  hours: null,
  hues: null,
  readV: null,
  readL: null,
};

const note = (id, text) => {
  const n = $(id);
  if (n) {
    n.innerHTML = `<p>${AST}${text}</p>`;
  }
};

export function render() {
  const m = S.model,
    P = isPort(),
    ax = S.axis;
  const vw = viewW(),
    vh = innerHeight;
  const launch = new Date(ax.launch);
  $("#oneLede").textContent =
    `${launch.getUTCMonth() + 1} 月 ${launch.getUTCDate()} 日上线，到年底一共 ${ax.days} 天。`;
  $("#envTag").hidden = !m || m.env === "production";

  $("#day").hidden = !m;
  $("#data").hidden = !m;
  $("#unavail").hidden = !!m;
  if (!m) {
    $("#unavailWhy").textContent =
      S.loadError === "signed-out"
        ? "登录已过期，重新登录后再来。"
        : "稍后再来看看。";
  }

  if (m) {
    renderDay(m, P);
    renderData(m, P, vw, vh);
  }
  renderLog(P, vw, vh);
  renderNotes(m);
  renderMe();
}

/* 02 · the first day */
function renderDay(m, P) {
  const L = m.launch || { members: null, topics: null, posts: null };
  $("#dayFacts").innerHTML = [
    ["位成员", L.members],
    ["个主题", L.topics],
    ["条帖子", L.posts],
  ]
    .map(
      ([t, v]) =>
        `<div><dt>${t}</dt><dd data-count="${v ?? ""}">${fmt(v)}</dd></div>`
    )
    .join("");
  const st = $("#day .stage").getBoundingClientRect(),
    svg = $("#daySvg");
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${st.width} ${st.height}`);
  const o = $(".day-o").getBoundingClientRect(),
    fs = parseFloat(getComputedStyle($(".day-date")).fontSize);
  const ox = o.left - st.left + (o.width + 0.065 * fs) / 2,
    oy = o.top - st.top + o.height / 2;
  const rule = $("#dayRule");
  rule.hidden = P;
  if (!P) {
    rule.style.top = `${o.top - st.top + o.height / 2 + fs * 0.365}px`;
  }
  el(
    "circle",
    {
      class: "anc",
      "data-dot": "a",
      "data-c": "sky",
      cx: ox,
      cy: oy,
      r: Math.max(7, fs * 0.075),
    },
    svg
  );
  const row = $("#dayRow").getBoundingClientRect(),
    n = Math.min(L.members || 0, 40);
  const step = Math.min(26, (row.width - 10) / Math.max(1, n - 1));
  for (let i = 0; i < n; i++) {
    el(
      "circle",
      {
        class: "launch-dot",
        r: Math.max(3.5, Math.min(7, step * 0.28)),
        cx: ox,
        cy: oy,
        "data-sx": ox,
        "data-sy": oy,
        "data-tx": row.left - st.left + 5 + i * step,
        "data-ty": row.top - st.top + row.height / 2,
      },
      svg
    );
  }
}

/* 03 · the almanac */
function renderLog(P, vw, vh) {
  const ax = S.axis;
  const rel = releases.items.filter(
    (r) => ax.index(r.date) >= 0 && ax.index(r.date) <= ax.today
  );
  $("#logH").textContent = `${ax.days} 天里，有 ${rel.length} 天上线了新东西`;
  const track = $("#logTrack"),
    list = $("#logList"),
    sec = $("#log");
  track.replaceChildren();
  list.replaceChildren();
  const itemsHtml = (r) =>
    r.items
      .map(
        (it) =>
          `<li>${esc(it.title)}${it.pr ? `<span>#${it.pr}</span>` : ""}</li>`
      )
      .join("");
  const asList = P || rm();
  sec.classList.toggle("as-list", asList);
  if (asList) {
    sec.style.height = "";
    let html = "",
      month = 0;
    rel.forEach((r) => {
      const i = ax.index(r.date),
        mo = ax.month(i);
      if (mo !== month) {
        month = mo;
        html += `<div class="log-month"><b>${mo}</b><span>${mo} 月</span></div>`;
      }
      html += `<div class="log-entry"><time datetime="${r.date}">${ax.label(i)}</time><ul>${itemsHtml(r)}</ul><i class="rule"></i></div>`;
    });
    html += `<p class="log-today-m">今天 ${ax.label(ax.today)}</p>`;
    list.innerHTML = html;
    return;
  }
  const dayW = clamp(vw * 0.042, 46, 66),
    padL = vw * 0.56,
    padR = vw * 0.5;
  const W = padL + ax.days * dayW + padR,
    H = vh;
  const base = Math.round(vh * 0.8),
    stemH = clamp(vh * 0.14, 80, 140),
    tierH = clamp(vh * 0.085, 56, 84),
    lw = clamp(vw * 0.145, 178, 232);
  track.style.width = `${W}px`;
  const svg = el(
    "svg",
    { width: W, height: H, viewBox: `0 0 ${W} ${H}` },
    track
  );
  el(
    "line",
    {
      class: "log-base",
      x1: padL - dayW,
      y1: base,
      x2: padL + ax.days * dayW,
      y2: base,
    },
    svg
  );
  const span = (cls, text, left, top) => {
    const s = document.createElement("span");
    s.className = cls;
    s.textContent = text;
    s.style.left = `${left}px`;
    s.style.top = `${top}px`;
    track.appendChild(s);
  };
  for (let i = 0; i < ax.days; i++) {
    const x = padL + i * dayW + 0.5,
      first = ax.isMonthStart(i);
    el(
      "line",
      {
        class: "log-stem" + (i > ax.today ? " future" : ""),
        x1: x,
        y1: base,
        x2: x,
        y2: base - (first ? 30 : 12),
      },
      svg
    );
    if (first) {
      span("month-num", String(ax.month(i)), x - 6, base);
      span("month-tag", `${ax.month(i)} 月`, x, base);
    }
  }
  const tx = padL + ax.today * dayW + 0.5;
  el(
    "line",
    { class: "log-today", x1: tx, y1: base, x2: tx, y2: vh * 0.3 },
    svg
  );
  span("today-tag", `今天 ${ax.label(ax.today)}`, tx, vh * 0.3);
  const tierEnd = [],
    pts = [[padL - dayW * 2, base]];
  rel.forEach((r, k) => {
    const i = ax.index(r.date),
      x = padL + i * dayW + 0.5;
    if (!r.highlight) {
      el(
        "line",
        {
          class: "log-rel minor",
          x1: x,
          y1: base,
          x2: x,
          y2: base - stemH * 0.45,
          "data-k": k,
        },
        svg
      );
      return;
    }
    let tier = 0;
    while (tier < 5 && (tierEnd[tier] ?? -1e9) > x - 8) {
      tier++;
    }
    if (tier >= 5) {
      tier = tierEnd.indexOf(Math.min(...tierEnd));
    }
    tierEnd[tier] = x + lw;
    const top = base - stemH - tier * tierH;
    el(
      "line",
      { class: "log-rel", x1: x, y1: base, x2: x, y2: top, "data-k": k },
      svg
    );
    pts.push([x, top]);
    const lab = document.createElement("div");
    lab.className = "log-label";
    lab.dataset.k = k;
    lab.dataset.x = x;
    lab.style.left = `${x - 1}px`;
    lab.style.top = `${top}px`;
    lab.style.setProperty("--lw", `${lw}px`);
    lab.innerHTML = `<time datetime="${r.date}">${ax.label(i)}</time><ul>${itemsHtml(r)}</ul>`;
    track.appendChild(lab);
  });
  pts.push([padL + ax.days * dayW + dayW * 2, base]);
  const band = el("path", { class: "log-band", d: smoothPath(pts) }, svg);
  const L = band.getTotalLength(),
    samples = [];
  for (let s = 0; s <= 600; s++) {
    const p = band.getPointAtLength((L * s) / 600);
    samples.push([p.x, p.y]);
  }
  track._geo = { W, padL, dayW, base, samples };
  sec.style.height = `${vh + (W - vw)}px`;
}

/* 04–07 · the shared stage: members → dial → aperture → reply band */
export function orbPoses(P) {
  const vw = viewW(),
    vh = innerHeight;
  if (P) {
    const t = vh * 0.1,
      short = vh < 700;
    const s4 = Math.min(vw * 0.84, vh * 0.44),
      s5 = Math.min(vw * 0.9, vh * (short ? 0.4 : 0.46)),
      s6 = Math.min(vw * 0.78, vh * (short ? 0.3 : 0.38));
    return [
      { cx: vw * 0.5, cy: t + s4 / 2 + vh * 0.03, size: s4 },
      { cx: vw * 0.5, cy: t + s5 / 2 + vh * 0.02, size: s5 },
      { cx: vw * 0.5, cy: t + s6 / 2 + vh * 0.03, size: s6 },
    ];
  }
  const s4 = Math.min(vh * 0.64, vw * 0.42),
    s5 = Math.min(vh * 0.72, vw * 0.48),
    s6 = Math.min(vh * 0.64, vw * 0.42);
  return [
    { cx: vw * 0.69, cy: vh * 0.53, size: s4 },
    { cx: vw * 0.5, cy: vh * 0.55, size: s5 },
    { cx: vw * 0.32, cy: vh * 0.54, size: s6 },
  ];
}
export const poseVars = (i) => {
  const p = orbPoses(isPort())[i],
    D = orbState.D;
  return { x: p.cx - D / 2, y: p.cy - D / 2, scale: p.size / D };
};

function renderData(m, P, vw, vh) {
  /* members */
  const n = m.members.total;
  $("#ppN").textContent = fmt(n);
  $("#ppN").style.setProperty("--n", fmt(n).length);
  $("#ppCopy").textContent =
    m.members.active30 == null
      ? ""
      : `过去 30 天里，有 ${fmt(m.members.active30)} 人来过。`;
  const plan = dotPlan(n, P ? 220 : 480);
  $("#ppLegend").textContent =
    plan.unit > 1 ? `每个点代表 ${fmt(plan.unit)} 位成员` : "";
  orbState.unit = plan.unit;

  const poses = orbPoses(P),
    D = Math.max(...poses.map((p) => p.size));
  orbState.D = D;
  const orb = $("#orb");
  orb.style.width = orb.style.height = `${D}px`;
  const cv = $("#field"),
    dpr = Math.min(1.5, devicePixelRatio || 1);
  cv.width = Math.round(D * 2 * dpr);
  cv.height = Math.round(D * 2 * dpr);
  Object.assign(field, { ctx: cv.getContext("2d"), D, dpr, pts: [] });
  const rand = rng(7),
    cnt = plan.count;
  for (let j = 0; j < cnt; j++) {
    let tx, ty, r;
    if (cnt <= 64) {
      [tx, ty] = arcPt(500, 500, 360, (j / cnt) * 360);
      r = Math.min(((360 * Math.PI) / cnt) * 0.42, 20);
    } else {
      const rr = Math.sqrt(lerp(200 * 200, 360 * 360, (j + 0.5) / cnt));
      [tx, ty] = arcPt(500, 500, rr, j * 137.508);
      r = Math.sqrt((Math.PI * (360 * 360 - 200 * 200)) / cnt) * 0.34;
    }
    const sx = P ? 500 + (rand() - 0.5) * 1600 : -480 + rand() * 260,
      sy = P ? 1180 + rand() * 300 : 500 + (rand() - 0.5) * 1500;
    const cx = lerp(sx, tx, 0.5) + (rand() - 0.5) * 500,
      cy = lerp(sy, ty, 0.5) - 300 * rand();
    const ang = Math.atan2(ty - 500, tx - 500);
    field.pts.push({
      sx,
      sy,
      cx,
      cy,
      tx,
      ty,
      r,
      rx: 500 + 360 * Math.cos(ang),
      ry: 500 + 360 * Math.sin(ang),
      start: (j / cnt) * 0.55 + rand() * 0.08,
    });
  }

  const os = $("#orbSvg");
  os.replaceChildren();
  el("circle", { class: "o-ring", cx: 500, cy: 500, r: 360 }, os);
  const ticks = el("g", { class: "o-ticks" }, os);
  for (let h = 0; h < 24; h++) {
    const major = h % 6 === 0,
      [x1, y1] = arcPt(500, 500, 376, h * 15),
      [x2, y2] = arcPt(500, 500, major ? 410 : 394, h * 15);
    el(
      "line",
      { class: "o-tick" + (major ? " major" : ""), x1, y1, x2, y2 },
      ticks
    );
    if (major) {
      const [lx, ly] = arcPt(500, 500, 450, h * 15);
      el(
        "text",
        { class: "o-lab", x: lx, y: ly + 9, "text-anchor": "middle" },
        ticks
      ).textContent = pad(h);
    }
  }
  const H = m.hours;
  orbState.hours = H;
  const bins = el("g", { class: "o-bins" }, os);
  if (H) {
    const shown = H.bins.filter((b) => !b.sup),
      maxShare = shown.length ? Math.max(...shown.map((b) => b.share)) : 1;
    const spanA = 360 / H.n,
      stepA = H.n > 12 ? 3 : 2.4;
    H.bins.forEach((b) => {
      const len = b.sup ? 26 : 24 + 176 * (b.share / (maxShare || 1));
      for (
        let a = b.i * spanA + 2.2;
        a <= (b.i + 1) * spanA - 2.2 + 1e-6;
        a += stepA
      ) {
        const [x1, y1] = arcPt(500, 500, 132, a),
          [x2, y2] = arcPt(500, 500, 132 + len, a);
        el(
          "line",
          {
            class:
              "o-bin" + (b.sup ? " sup" : "") + (b === H.peak ? " peak" : ""),
            x1,
            y1,
            x2,
            y2,
            "data-x1": x1,
            "data-y1": y1,
            "data-ex": x2,
            "data-ey": y2,
            "data-b": b.i,
          },
          bins
        );
      }
    });
  }
  const hand = el("g", { class: "o-handg" }, os);
  el("line", { class: "o-hand", x1: 500, y1: 118, x2: 500, y2: 162 }, hand);
  el(
    "circle",
    {
      class: "anc hand-a",
      "data-dot": "a",
      "data-c": "sky",
      "data-o": 0,
      cx: 500,
      cy: 140,
      r: 16,
    },
    hand
  );
  orbState.readV = el(
    "text",
    { class: "o-read-v", x: 500, y: 528, "text-anchor": "middle" },
    os
  );
  orbState.readL = el(
    "text",
    { class: "o-read-l", x: 500, y: 582, "text-anchor": "middle" },
    os
  );
  const p0 = field.pts[0] || { tx: 500, ty: 140 };
  el(
    "circle",
    {
      class: "anc people-a",
      "data-dot": "a",
      "data-c": "sky",
      "data-o": 1,
      cx: p0.tx,
      cy: p0.ty,
      r: 17,
    },
    os
  );
  const C = m.cats;
  orbState.cats = C;
  const blades = el("g", { class: "blades" }, os);
  const bladeHues = hueMap(C ? C.rows : []);
  (C ? C.rows : []).forEach((r, i) =>
    el(
      "path",
      {
        class: `blade ${hueClass(bladeHues, r)}` + (r.sup ? " sup" : ""),
        "data-i": i,
      },
      blades
    )
  );
  el(
    "circle",
    {
      class: "anc blade-a",
      "data-dot": "a",
      "data-c": "sky",
      "data-o": 0,
      cx: 500,
      cy: 500,
      r: 16,
    },
    os
  );
  el(
    "circle",
    {
      class: "anc blade-b",
      "data-dot": "b",
      "data-c": "paper",
      "data-o": 0,
      cx: 500,
      cy: 500,
      r: 13,
    },
    os
  );
  drawBlades(1, 0);

  /* rhythm */
  $("#prH").textContent = !H
    ? "发帖时段暂时算不出来"
    : H.peak
      ? `${H.peak.label} 点最热闹`
      : "每个时段发帖的人都还不多";
  $("#prCopy").textContent =
    H && H.peak ? `一天的帖子里，${pct(H.peak.share)} 发在这个时段。` : "";
  setReadout(null);
  const sp = $("#spark");
  sp.replaceChildren();
  const wk = m.series || [],
    last = wk.length - 1;
  const known = wk
    .map((p, i) => ({ i, v: p.future ? null : p.v }))
    .filter((p) => p.v != null);
  const wmax = known.length ? Math.max(...known.map((p) => p.v)) : 1;
  const wx = (i) => 6 + i * (288 / Math.max(1, last)),
    wy = (v) => 84 - (v / (wmax || 1)) * 70;
  el("line", { class: "spark-axis", x1: 0, y1: 88, x2: 300, y2: 88 }, sp);
  let d = "",
    prev = -2;
  known.forEach((p) => {
    d += `${p.i === prev + 1 ? "L" : "M"}${wx(p.i)} ${wy(p.v)}`;
    prev = p.i;
  });
  if (d) {
    el("path", { class: "spark-line", d }, sp);
  }
  const firstFuture = wk.findIndex((p) => p.future);
  if (firstFuture > 0) {
    el(
      "path",
      { class: "spark-future", d: `M${wx(firstFuture - 1)} 88L${wx(last)} 88` },
      sp
    );
  }
  const lastKnown = known[known.length - 1];
  if (lastKnown) {
    el(
      "circle",
      {
        class: "spark-end",
        cx: wx(lastKnown.i),
        cy: wy(lastKnown.v),
        r: 4,
        fill: "#86c3f5",
      },
      sp
    );
  }

  /* spaces */
  const hues = hueMap(C ? C.rows : []);
  orbState.hues = hues;
  const top = C && C.rows[0];
  $("#psH").innerHTML = !C
    ? "分类数据暂时算不出来"
    : top.other
      ? `主题分散在 ${fmt(C.merged || C.rows.length)} 个分类里`
      : `<i class="chip ${hueClass(hues, top)}"></i>${esc(top.n)}的主题最多`;
  $("#psList").innerHTML = (C ? C.rows : [])
    .map(
      (r, i) =>
        `<li><button class="ps-row ${hueClass(hues, r)}" type="button" data-i="${i}" aria-pressed="false"><b><i class="chip"></i>${esc(r.n)}</b><span>${fmt(r.v)}</span><span>${pct(r.share)}</span><i class="bar" data-w="${r.share ?? 0}"></i></button></li>`
    )
    .join("");
  renderWall(m, C, hues, P);
  const units = (count, kind) => {
    if (!count) {
      return "";
    }
    const pl = dotPlan(count, 40);
    return `<span class="units ${kind}" aria-hidden="true">${"<i></i>".repeat(pl.count)}${pl.unit > 1 ? `<small>每个 ${fmt(pl.unit)}</small>` : ""}</span>`;
  };
  $("#psFacts").innerHTML = [
    [m.calendar.official, "场官方活动", "dots"],
    [m.calendar.added, "次加进个人日历", "dots"],
    [m.guides, "篇使用指南", "ticks"],
  ]
    .map(
      ([v, t, kind]) =>
        `<div><dt>${t}</dt><dd>${fmt(v)}${units(v, kind)}</dd></div>`
    )
    .join("");
  bindIsolate();

  /* reply */
  renderReply(m, P, vw, vh);
}

/* Every topic as one stem, coloured by its category and grouped in the ranking's order. */
function renderWall(m, C, hues, P) {
  const wall = $("#psWall"),
    fig = wall.parentElement;
  const total = m.topics || 0;
  fig.hidden = !C || !total;
  if (fig.hidden) {
    wall.replaceChildren();
    return;
  }
  // Many category rows leave less height for the wall: fewer marks, fewer rows.
  const many = C.rows.length > 4;
  const plan = dotPlan(total, P ? (many ? 90 : 150) : many ? 180 : 260);
  const known = C.rows.map((r) => (r.sup ? null : r.v));
  const knownSum = known.reduce((a, v) => a + (v || 0), 0);
  const per = apportion(
    known,
    Math.min(plan.count, Math.round((knownSum / total) * plan.count))
  );
  let html = "";
  C.rows.forEach((r, i) => {
    html += `<i class="${hueClass(hues, r)}"></i>`.repeat(per[i]);
  });
  html += '<i class="hue-o"></i>'.repeat(
    Math.max(0, plan.count - per.reduce((a, v) => a + v, 0))
  );
  wall.innerHTML = html;
  const maxRows = P ? (many ? 3 : 6) : many ? 3 : 5;
  const cols = Math.min(
    P ? 36 : 64,
    Math.max(P ? 12 : 16, Math.ceil(plan.count / maxRows))
  );
  $("#psList").classList.toggle("many", many);
  $("#pSpaces").classList.toggle("many", many);
  wall.style.setProperty("--cols", cols);
  $("#psWallCap").textContent =
    plan.unit > 1
      ? `${fmt(total)} 个主题，一根线代表 ${fmt(plan.unit)} 个`
      : `${fmt(total)} 个主题，一根线一个`;
}

function renderReply(m, P, vw, vh) {
  const rate = m.replyRate;
  $("#prePct").textContent = pct(rate);
  $("#prePct").classList.toggle("is-null", rate == null);
  $("#preWho").textContent =
    m.responders == null ? "" : `${fmt(m.responders)} 位成员回过别人的帖子。`;
  $("#preMed").innerHTML =
    `${m.medianH == null ? "—" : m.medianH}<small>小时</small>`;
  $("#preLikes").innerHTML = `${fmt(m.likes)}<small>次</small>`;

  /* one dot per topic; the answered share fills from the first dot on */
  const N = m.replyTopics ?? m.topics ?? 0;
  const lat = $("#preLattice");
  lat.parentElement.hidden = !N || rate == null;
  if (!lat.parentElement.hidden) {
    const lp = dotPlan(N, P ? 120 : 180);
    const on = Math.round(rate * lp.count);
    lat.innerHTML = Array.from(
      { length: lp.count },
      (_, i) => `<i${i < on ? ' class="on"' : ""}></i>`
    ).join("");
    $("#preLatticeCap").textContent =
      lp.unit > 1 ? `一个点代表 ${fmt(lp.unit)} 个主题` : "一个点是一个主题";
  } else {
    lat.replaceChildren();
  }

  /* how long the answered topics waited, one column per range */
  const W = m.waits,
    ws = $("#preWaits");
  ws.replaceChildren();
  ws.parentElement.hidden = !W;
  if (W) {
    const n = W.length,
      gap = 12,
      bw = (600 - gap * (n - 1)) / n,
      base = 196;
    const shown = W.filter((b) => !b.sup),
      max = shown.length ? Math.max(...shown.map((b) => b.share)) : 1;
    el("line", { class: "w-axis", x1: 0, y1: base, x2: 600, y2: base }, ws);
    const mw = Math.min(bw * 0.56, 96);
    W.forEach((b, i) => {
      const cx = i * (bw + gap) + bw / 2,
        x = cx - mw / 2,
        h = b.sup ? 26 : Math.max(6, (b.share / max) * 150);
      el(
        "path",
        {
          class: "w-bar" + (b.sup ? " sup" : ""),
          d: `M${x} ${base}V${base - h + 4}Q${x} ${base - h} ${x + 4} ${base - h}H${x + mw - 4}Q${x + mw} ${base - h} ${x + mw} ${base - h + 4}V${base}Z`,
          "data-b": i,
        },
        ws
      );
      el(
        "text",
        { class: "w-v", x: cx, y: base - h - 12, "text-anchor": "middle" },
        ws
      ).textContent = pct(b.share);
      el(
        "text",
        { class: "w-l", x: cx, y: base + 34, "text-anchor": "middle" },
        ws
      ).textContent = waitLabel(b.from, b.to);
    });
    if (m.medianH != null) {
      const i = W.findIndex(
        (b) => m.medianH >= b.from && (b.to == null || m.medianH < b.to)
      );
      if (i >= 0) {
        const b = W[i],
          f = b.to == null ? 0.25 : (m.medianH - b.from) / (b.to - b.from);
        el(
          "circle",
          { class: "w-med", cx: i * (bw + gap) + f * bw, cy: base, r: 7 },
          ws
        );
      }
    }
    $("#preWaitsSr").textContent = W.map(
      (b) => `${waitLabel(b.from, b.to)}：${pct(b.share)}`
    ).join("，");
  }

  /* the band joins an answered topic to the typical wait */
  const rs = $("#replySvg"),
    dst = $("#data .stage").getBoundingClientRect();
  rs.replaceChildren();
  rs.setAttribute("viewBox", `0 0 ${dst.width} ${dst.height}`);
  const at = (node, dx = 0.5, dy = 0.5) => {
    const r = node.getBoundingClientRect();
    return [r.left + r.width * dx - dst.left, r.top + r.height * dy - dst.top];
  };
  const firstDot = $("#preLattice i.on") || $("#preLattice i");
  const medNode = $("#preWaits .w-med");
  const A = firstDot
      ? at(firstDot)
      : P
        ? [vw * 0.1, vh * 0.82]
        : [vw * 0.16, vh * 0.44],
    B = medNode ? at(medNode) : at($("#preMed"), 0, 0.5);
  const dy = B[1] - A[1],
    sw = P ? vw * 0.18 : vw * 0.12;
  const c1 = [A[0] - sw, A[1] + dy * 0.45],
    c2 = [B[0] + sw, B[1] - dy * 0.45];
  const sp2 = splitCubic(A, c1, c2, B, rate ?? 0);
  el("path", { class: "band-rest", d: sp2.rest }, rs);
  if (rate) {
    el("path", { class: "band-solid", d: sp2.first }, rs);
  }
  el(
    "circle",
    {
      class: "anc reply-a",
      "data-dot": "a",
      "data-c": "sky",
      "data-o": 0,
      cx: A[0],
      cy: A[1],
      r: 11,
    },
    rs
  );
  el(
    "circle",
    {
      class: "anc reply-b",
      "data-dot": "b",
      "data-c": "paper",
      "data-o": 0,
      cx: B[0],
      cy: B[1],
      r: 11,
    },
    rs
  );
  applyRatios($("#data"));
}

function renderNotes(m) {
  const k = m ? m.k : 5;
  note("#n-people", "不算匿名账号和机器人。");
  note(
    "#n-rhythm",
    `北京时间。${m && m.hours && m.hours.bins.some((b) => b.sup) ? `虚线时段发帖不到 ${k} 人。` : ""}`
  );
  note(
    "#n-spaces",
    `只算公开分类。${m && m.cats && m.cats.merged ? `不到 ${k} 人发帖的并入其他。` : ""}`
  );
  note("#n-reply", "中位数。一半的主题比这更快。");
  $("#nEndK").textContent = `不到 ${k} 人的不单列。`;
  const asOf = m ? m.asOf : null;
  if (asOf) {
    const d = S.axis.asOfDate,
      t = new Intl.DateTimeFormat("en-GB", {
        timeZone: m.window.timeZone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date(asOf));
    $("#nEndAsOf").textContent =
      `北京时间，截至 ${+d.slice(5, 7)} 月 ${+d.slice(8, 10)} 日 ${t}。`;
  } else {
    $("#nEndAsOf").textContent = "北京时间。";
  }
  $$(".note").forEach((n) => {
    const f = n.querySelector("p");
    if (f && !n.querySelector("svg")) {
      f.insertAdjacentHTML("afterbegin", AST);
    }
  });
}

export function drawField() {
  const { ctx, D, dpr, pts } = field;
  if (!ctx) {
    return;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const k = (D / 1000) * dpr;
  ctx.setTransform(k, 0, 0, k, 500 * k, 500 * k);
  const alpha = 1 - field.fade;
  if (alpha <= 0) {
    return;
  }
  ctx.fillStyle = `rgba(244,244,237,${alpha})`;
  for (const q of pts) {
    const local = clamp((field.p - q.start) / 0.42);
    if (local <= 0) {
      continue;
    }
    const e = outCubic(local),
      u = 1 - e;
    let x = u * u * q.sx + 2 * u * e * q.cx + e * e * q.tx,
      y = u * u * q.sy + 2 * u * e * q.cy + e * e * q.ty;
    x = lerp(x, q.rx, field.c);
    y = lerp(y, q.ry, field.c);
    ctx.beginPath();
    ctx.arc(
      x,
      y,
      q.r * (0.45 + 0.55 * e) * (1 - field.c * 0.55),
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

export function drawBlades(open, collapse) {
  const C = orbState.cats;
  if (!C) {
    return;
  }
  const paths = $$("#orbSvg .blade"),
    gap = 1.6;
  let acc = 0;
  C.rows.forEach((r, i) => {
    const share = r.share ?? 0,
      spanA = share * 360,
      a0 = acc + gap / 2,
      full = Math.max(0, spanA - gap);
    let a1 = a0 + full * open;
    if (collapse > 0 && !(i === 0 || i === C.rows.length - 1)) {
      a1 = lerp(a1, a0, collapse);
    }
    paths[i].setAttribute("d", sector(500, 500, 268, 360, a0, a1));
    acc += spanA;
  });
  const first = C.rows[0],
    [ax, ay] = arcPt(500, 500, 404, gap / 2);
  const [bx, by] = arcPt(
    500,
    500,
    404,
    gap / 2 + Math.max(0, (first.share ?? 0) * 360 - gap) * open
  );
  const ba = $("#orbSvg .blade-a"),
    bb = $("#orbSvg .blade-b");
  if (ba) {
    ba.setAttribute("cx", ax);
    ba.setAttribute("cy", ay);
    bb.setAttribute("cx", bx);
    bb.setAttribute("cy", by);
  }
}

let readBin = -2;
export function setReadout(deg) {
  const H = orbState.hours;
  if (!H || !orbState.readV) {
    return;
  }
  const g = $("#orbSvg .o-bins");
  if (deg == null) {
    orbState.readV.textContent = "";
    orbState.readL.textContent = "";
    g.classList.remove("reading");
    readBin = -2;
    return;
  }
  const b =
    H.bins[
      Math.min(H.n - 1, Math.floor((((deg % 360) + 360) % 360) / (360 / H.n)))
    ];
  if (b.i === readBin) {
    return;
  }
  readBin = b.i;
  orbState.readV.textContent = b.sup ? "—" : pct(b.share);
  orbState.readL.textContent = `${b.label} 点`;
  g.classList.add("reading");
  $$("#orbSvg .o-bin").forEach((l) =>
    l.classList.toggle("cur", +l.dataset.b === b.i)
  );
}

function bindIsolate() {
  const g = $("#orbSvg .blades"),
    rows = $$("#psList .ps-row");
  let pinned = null;
  const set = (i) => {
    g.classList.toggle("isolate", i != null);
    $$("#orbSvg .blade").forEach((b) =>
      b.classList.toggle("on", +b.dataset.i === i)
    );
    rows.forEach((r) => {
      const on = +r.dataset.i === i;
      r.classList.toggle("on", on);
      r.setAttribute("aria-pressed", String(on));
    });
  };
  rows.forEach((r) => {
    const i = +r.dataset.i;
    r.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse") {
        set(i);
      }
    });
    r.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") {
        set(pinned);
      }
    });
    r.addEventListener("focus", () => set(i));
    r.addEventListener("blur", () => set(pinned));
    r.addEventListener("click", () => {
      pinned = pinned === i ? null : i;
      set(pinned);
    });
  });
}
