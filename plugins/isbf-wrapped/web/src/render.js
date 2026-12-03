import releases from "../content/2026/releases.json";
import { longestRun } from "./lib/calendar.js";
import { arcPt, sector, smoothPath, splitCubic } from "./lib/geometry.js";
import { dotPlan } from "./lib/scale.js";
import {
  $,
  $$,
  clamp,
  el,
  esc,
  fmt,
  lerp,
  outCubic,
  pad,
  pct,
  rng,
} from "./lib/util.js";
import { isPort, rm, S, viewW } from "./state.js";

export const AST =
  '<svg viewBox="8 8 32 32" aria-hidden="true"><path d="M22 8h4v11l8-8 3 3-8 8h11v4H29l8 8-3 3-8-8v11h-4V29l-8 8-3-3 8-8H8v-4h11l-8-8 3-3 8 8Z"/></svg>';
export const field = { pts: [], p: 1, c: 0, fade: 0, ctx: null, D: 0, dpr: 1 };
export const orbState = {
  D: 0,
  unit: 1,
  cats: null,
  hours: null,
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
  (C ? C.rows : []).forEach((r, i) =>
    el("path", { class: "blade" + (r.sup ? " sup" : ""), "data-i": i }, blades)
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
  $("#psH").textContent = !C
    ? "分类数据暂时算不出来"
    : C.rows[0].other
      ? `主题分散在 ${fmt(C.merged || C.rows.length)} 个分类里`
      : `${C.rows[0].n}的主题最多`;
  $("#psList").innerHTML = (C ? C.rows : [])
    .map(
      (r, i) =>
        `<li><button class="ps-row" type="button" data-i="${i}" aria-pressed="false"><b>${esc(r.n)}</b><span>${fmt(r.v)}</span><span>${pct(r.share)}</span></button></li>`
    )
    .join("");
  $("#psFacts").innerHTML = [
    [m.calendar.official, "场官方活动"],
    [m.calendar.added, "次加进个人日历"],
    [m.guides, "篇使用指南"],
  ]
    .map(([v, t]) => `<div><dt>${t}</dt><dd>${fmt(v)}</dd></div>`)
    .join("");
  bindIsolate();

  /* reply */
  $("#prePct").textContent = pct(m.replyRate);
  $("#prePct").classList.toggle("is-null", m.replyRate == null);
  $("#preMed").innerHTML =
    `${m.medianH == null ? "—" : m.medianH}<small>小时</small>`;
  $("#preLikes").innerHTML = `${fmt(m.likes)}<small>次</small>`;
  const md = $("#medDial");
  md.replaceChildren();
  el("circle", { class: "med-track", cx: 60, cy: 60, r: 50 }, md);
  if (m.medianH != null) {
    const ang = Math.min(359.9, (m.medianH / 24) * 360),
      [ex, ey] = arcPt(60, 60, 50, ang);
    el(
      "path",
      {
        class: "med-arc",
        d: `M60 10A50 50 0 ${ang > 180 ? 1 : 0} 1 ${ex} ${ey}`,
      },
      md
    );
  }
  const rs = $("#replySvg"),
    dst = $("#data .stage").getBoundingClientRect();
  rs.replaceChildren();
  rs.setAttribute("viewBox", `0 0 ${dst.width} ${dst.height}`);
  const A = P ? [vw * 0.16, vh * 0.44] : [vw * 0.1, vh * 0.82],
    B = P ? [vw * 0.84, vh * 0.62] : [vw * 0.86, vh * 0.26];
  const c1 = P
      ? [A[0], lerp(A[1], B[1], 0.55)]
      : [lerp(A[0], B[0], 0.55), A[1]],
    c2 = P ? [B[0], lerp(A[1], B[1], 0.45)] : [lerp(A[0], B[0], 0.45), B[1]];
  const sp2 = splitCubic(A, c1, c2, B, m.replyRate ?? 0);
  el("path", { class: "band-rest", d: sp2.rest }, rs);
  if (m.replyRate) {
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
      r: 15,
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
      r: 15,
    },
    rs
  );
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

/* 08 · personal act, rendered only after the reveal */
export function renderMe() {
  $$("main > .me").forEach((n) => n.remove());
  const me = S.me;
  if (!S.revealed || !me) {
    return;
  }
  const ax = S.axis,
    gate = $("#you");
  const mk = (cls, inner, ground = "ink") => {
    const s = document.createElement("section");
    s.id = cls;
    s.className = `ch me ${cls}`;
    s.dataset.ground = ground;
    s.dataset.chapter = "7";
    s.innerHTML = `<div class="stage"><div class="wrap grid me-grid">${inner}</div></div>`;
    return s;
  };
  const out = [];
  const visits = me.visits.slice(0, ax.today + 1);
  if (!me.hasPosts) {
    out.push(
      mk(
        "me-empty",
        `<h3 class="zh-d big">这一年，你还在旁观。</h3><div class="txt"><p class="me-sub">开站以来你来过 ${fmt(me.visitDays)} 天，还没有发过帖子。</p><a class="btn btn-sky" href="/new-topic">发第一个主题</a><span class="anc-mini" data-dot="a" data-c="sky"></span></div>`
      )
    );
  } else {
    const fi = me.first ? ax.index(me.first) : null;
    const run = longestRun(visits);
    const st =
      me.streak && me.streak.from && me.streak.to
        ? {
            len: me.streak.len,
            start: ax.index(me.streak.from),
            end: ax.index(me.streak.to),
          }
        : run;
    const stems = (hit, streak) =>
      Array.from({ length: ax.days }, (_, i) => {
        let c = i > ax.today ? "future" : visits[i] ? "on" : "off";
        if (streak && st.len > 1 && i >= st.start && i <= st.end) {
          c += " streak";
        }
        if (hit === i) {
          c += " hit";
        }
        const anchor =
          hit === i || (streak && i === st.end)
            ? '<b class="anc-h" data-dot="a" data-c="sky"></b>'
            : "";
        const tag =
          streak && st.len > 1 && i === st.start
            ? `<span class="streak-tag">最长连续 ${st.len} 天</span>`
            : "";
        return `<i class="${c}">${anchor}${tag}</i>`;
      }).join("");
    if (fi != null) {
      const d = me.first;
      out.push(
        mk(
          "me-first",
          `<p class="num big lead">${ax.label(fi)}</p><div class="txt sup"><p class="me-line">你在 ${+d.slice(5, 7)} 月 ${+d.slice(8, 10)} 日发出了第一条帖子。</p><p class="me-sub">那是开站第 ${fi + 1} 天。</p></div><div class="stems deco" aria-hidden="true">${stems(fi, false)}</div>`
        )
      );
    }
    out.push(
      mk(
        "me-words",
        `<div class="a sup"><p class="num">${fmt(me.topics)}</p><p class="lab">个主题</p></div><div class="b lead"><p class="num">${fmt(me.replies)}<span class="anc-inline" data-dot="a" data-c="sky"></span></p><p class="lab">条回复</p></div>`
      )
    );
    if (me.likesGiven != null && me.likesReceived != null) {
      out.push(
        mk(
          "me-likes",
          `<div class="row"><div class="lead"><p class="num">${fmt(me.likesGiven)}</p><p class="lab">你点出的赞</p></div><svg viewBox="0 0 1000 400" class="deco" aria-hidden="true"><path class="lk-out" d="M70 200Q500 10 930 200"/><path class="lk-in" d="M930 200Q500 390 70 200"/><circle class="anc" data-dot="a" data-c="sky" cx="70" cy="200" r="20"/><circle class="anc" data-dot="b" data-c="paper" cx="930" cy="200" r="16"/></svg><div class="right sup"><p class="num">${fmt(me.likesReceived)}</p><p class="lab">你收到的赞</p></div></div>`
        )
      );
    }
    out.push(
      mk(
        "me-days",
        `<p class="big lead"><span class="num">${fmt(me.visitDays)}</span><span class="zh-d">天</span></p><div class="txt sup"><p class="me-line">开站以来的 ${ax.today + 1} 天里，你来过 ${fmt(me.visitDays)} 天。</p>${st.len > 1 ? `<p class="me-sub">最长连着来了 ${st.len} 天。</p>` : ""}</div><div class="stems deco" aria-hidden="true">${stems(null, true)}</div>`
      )
    );
    const C = S.model && S.model.cats;
    if (me.cat) {
      // The ring shows the community's category shares with the viewer's own blade lit. When that
      // category was merged into “其他” (too few authors), there is no blade to light, so no ring.
      let acc = 0,
        bl = "",
        anc = "";
      (C ? C.rows : []).forEach((r) => {
        const share = r.share ?? 0,
          a0 = acc + 0.8,
          a1 = acc + share * 360 - 0.8,
          on = r.n === me.cat.n && share > 0;
        bl += `<path class="blade${on ? " on" : ""}" d="${sector(500, 500, 268, 360, a0, a1)}"/>`;
        if (on) {
          const [x, y] = arcPt(500, 500, 314, (a0 + a1) / 2);
          anc = `<circle class="anc" data-dot="a" data-c="ink" cx="${x}" cy="${y}" r="18"/>`;
        }
        acc += share * 360;
      });
      const ring = anc
        ? `<div class="ring deco" aria-hidden="true"><svg viewBox="0 0 1000 1000">${bl}${anc}</svg></div>`
        : "";
      const dot = anc
        ? ""
        : '<span class="anc-inline" data-dot="a" data-c="sky"></span>';
      out.push(
        mk(
          "me-place",
          `<p class="zh-d big lead">${esc(me.cat.n)}${dot}</p><div class="txt sup"><p class="me-line">你的 ${fmt(me.topics)} 个主题里，有 ${fmt(me.cat.v)} 个发在这里。</p></div>${ring}`
        )
      );
    }
    if (me.level) {
      const ev = me.events || 0;
      out.push(
        mk(
          "me-level",
          `<p class="num big lead">${esc(me.level.name)}<span class="anc-inline" data-dot="a" data-c="sky"></span></p><div class="txt sup"><p class="me-line">你现在是 ${esc(me.level.name)}。</p>${ev ? `<p class="me-sub">你把 ${fmt(ev)} 个官方活动加进了自己的日历。</p><div class="ev-dots" aria-hidden="true">${"<i></i>".repeat(Math.min(ev, 24))}</div>` : ""}</div>`
        )
      );
    }
    const facts = [
      ["第一条", fi != null ? ax.label(fi) : "—"],
      ["主题", fmt(me.topics)],
      ["回复", fmt(me.replies)],
      ["收到的赞", fmt(me.likesReceived)],
      ["来过", `${fmt(me.visitDays)} 天`],
      ["等级", me.level ? esc(me.level.name) : "—"],
    ];
    out.push(
      mk(
        "me-o",
        `<h3 class="zh-d title lead">这是你的<br>${me.year}。</h3><div class="ring deco" aria-hidden="true"><svg viewBox="0 0 1000 1000"><circle class="o-mine" cx="500" cy="500" r="330"/><circle class="anc" data-dot="a" data-c="ink" cx="830" cy="500" r="26"/><circle class="anc" data-dot="b" data-c="paper" cx="170" cy="500" r="26"/></svg></div><dl class="sup">${facts.map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join("")}</dl>`,
        "sky"
      )
    );
  }
  out.reverse().forEach((s) => gate.after(s));
  const place = $("#me-place .big");
  if (place) {
    place.style.setProperty("--n", [...place.textContent].length);
  }
}
