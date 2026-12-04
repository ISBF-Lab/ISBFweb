/* 08 · the personal act, rendered only after the viewer reveals it */
import { longestRun } from "./lib/calendar.js";
import { arcPt, sector } from "./lib/geometry.js";
import { hueClass, hueMap, personalHueMap } from "./lib/palette.js";
import {
  hourWords,
  monthDays,
  readTime,
  rhythmLine,
  weekdayCounts,
  WEEKDAYS,
} from "./lib/personal.js";
import { dotPlan } from "./lib/scale.js";
import { $, $$, applyRatios, esc, fmt, pad } from "./lib/util.js";
import { S } from "./state.js";

function mk(cls, inner, ground = "ink") {
  const s = document.createElement("section");
  s.id = cls;
  s.className = `ch me ${cls}`;
  s.dataset.ground = ground;
  s.dataset.chapter = "7";
  s.innerHTML = `<div class="stage"><div class="wrap grid me-grid">${inner}</div></div>`;
  return s;
}

const dots = (n, max = 48) => {
  if (!n) {
    return "";
  }
  const pl = dotPlan(n, max);
  return `<span class="ppl" aria-hidden="true">${"<i></i>".repeat(pl.count)}</span>${pl.unit > 1 ? `<small class="ppl-u">一个点代表 ${fmt(pl.unit)} 位</small>` : ""}`;
};

/* Day stems from launch to the end of the year; the streak and one chosen day can be lit. */
function stemsHtml(ctx, hit, streak) {
  const { ax, visits, st } = ctx;
  return Array.from({ length: ax.days }, (_, i) => {
    let c = i > ax.today ? "future" : visits[i] ? "on" : "off";
    if (streak && st.len > 1 && i >= st.start && i <= st.end) {
      c += " streak";
    }
    if (hit === i) {
      c += " hit";
    }
    const anchor =
      hit === i || (streak && i === st.end)
        ? '<b class="anc-h" data-dot="a" data-c="sun"></b>'
        : "";
    const tag =
      streak && st.len > 1 && i === st.start
        ? `<span class="streak-tag">最长连续 ${st.len} 天</span>`
        : "";
    return `<i class="${c}">${anchor}${tag}</i>`;
  }).join("");
}

/* Weekly columns from the launch week to the last week of the year. */
function weeksHtml(weekly, series, cls) {
  const past = weekly.filter((w) => !w.future);
  const val = (w) => series.reduce((a, k) => a + (w[k] || 0), 0);
  const max = Math.max(1, ...past.map(val));
  let lastMonth = null;
  const cols = weekly
    .map((w) => {
      const month = +w.startsOn.slice(5, 7);
      const label = month !== lastMonth ? `${month} 月` : "";
      lastMonth = month;
      const parts = w.future
        ? ""
        : series
            .map((k) => `<b class="s-${k}" data-h="${(w[k] || 0) / max}"></b>`)
            .join("");
      return `<i class="${w.future ? "future" : "past"}">${parts}${label ? `<span>${label}</span>` : ""}</i>`;
    })
    .join("");
  return `<div class="wk ${cls} deco" aria-hidden="true">${cols}</div>`;
}

function pageEmpty({ me }) {
  return mk(
    "me-empty",
    `<h3 class="zh-d big lead">这一年，你还在旁观。</h3><div class="txt sup"><p class="me-sub">开站以来你来过 ${fmt(me.visitDays)} 天，还没有发过帖子。</p><a class="btn btn-sun" href="/new-topic">发第一个主题</a><span class="anc-mini" data-dot="a" data-c="sun"></span></div>`
  );
}

function pageFirst(ctx) {
  const { me, ax } = ctx;
  const fp = me.firstPost;
  const day = fp ? fp.on : me.first;
  if (!day) {
    return null;
  }
  const fi = ax.index(day);
  const what = fp
    ? [
        fp.kind === "topic" ? "是一个主题" : "是一条回复",
        fp.cat ? `发在“${esc(fp.cat.n)}”` : "",
        fp.hour != null ? hourWords(fp.hour) : "",
      ]
        .filter(Boolean)
        .join("，")
    : "";
  let clock = "";
  if (fp && fp.hour != null) {
    let ticks = "";
    for (let h = 0; h < 24; h++) {
      const [x1, y1] = arcPt(60, 60, 50, h * 15),
        [x2, y2] = arcPt(60, 60, h % 6 ? 45 : 40, h * 15);
      ticks += `<line class="ck-t" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    }
    const [hx, hy] = arcPt(60, 60, 33, fp.hour * 15 + 7.5);
    clock = `<svg class="clock" viewBox="0 0 120 120" aria-hidden="true">${ticks}<line class="ck-h" x1="60" y1="60" x2="${hx}" y2="${hy}"/><circle class="ck-c" cx="60" cy="60" r="4"/></svg>`;
  }
  return mk(
    "me-first",
    `<p class="num big lead">${ax.label(fi)}</p><div class="txt sup">${clock}<div><p class="me-line">你在 ${+day.slice(5, 7)} 月 ${+day.slice(8, 10)} 日发出了第一条帖子。</p><p class="me-sub">${what ? `${what}。` : ""}开站第 ${fi + 1} 天。</p></div></div><div class="stems deco" aria-hidden="true">${stemsHtml(ctx, fi, false)}</div>`
  );
}

function pageWords({ me }) {
  const p = me.people;
  const who =
    p &&
    p.repliedTo != null &&
    p.repliedBy != null &&
    (p.repliedTo || p.repliedBy)
      ? `<p class="me-sub">你回复过 ${fmt(p.repliedTo)} 位成员，${fmt(p.repliedBy)} 位成员回复过你。</p>`
      : "";
  const weeks = me.weekly
    ? `${weeksHtml(me.weekly, ["replies", "topics"], "wk-words")}<p class="wk-key" aria-hidden="true"><i class="k-topics"></i>主题<i class="k-replies"></i>回复</p>`
    : "";
  return mk(
    "me-words",
    `<div class="a sup"><p class="num">${fmt(me.topics)}</p><p class="lab">个主题</p>${who}</div><div class="b lead"><p class="num">${fmt(me.replies)}<span class="anc-inline" data-dot="a" data-c="sun"></span></p><p class="lab">条回复</p></div>${weeks}`
  );
}

function pageHours({ me }) {
  const H = me.hours;
  const rl = H && rhythmLine(H);
  if (!rl) {
    return null;
  }
  const total = H.reduce((a, v) => a + v, 0),
    max = Math.max(...H);
  let svg = '<circle class="hd-ring" cx="500" cy="500" r="380"/>';
  for (let h = 0; h < 24; h++) {
    const [x1, y1] = arcPt(500, 500, 392, h * 15),
      [x2, y2] = arcPt(500, 500, h % 6 ? 408 : 424, h * 15);
    svg += `<line class="hd-t${h % 6 ? "" : " major"}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    if (h % 6 === 0) {
      const [lx, ly] = arcPt(500, 500, 462, h * 15);
      svg += `<text class="hd-l" x="${lx}" y="${ly + 10}" text-anchor="middle">${pad(h)}</text>`;
    }
  }
  H.forEach((v, h) => {
    const a = h * 15 + 7.5;
    const len = v ? 40 + (v / max) * 180 : 0;
    const [x1, y1] = arcPt(500, 500, 150, a),
      [x2, y2] = arcPt(500, 500, 150 + Math.max(len, 6), a);
    svg += `<line class="hd-b${v ? "" : " zero"}${h === rl.peak ? " peak" : ""}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    if (h === rl.peak) {
      const [ax, ay] = arcPt(500, 500, 150 + len + 30, a);
      svg += `<circle class="anc" data-dot="a" data-c="sun" cx="${ax}" cy="${ay}" r="16"/>`;
    }
  });
  const sub =
    rl.text.startsWith("你最常在") && total > 1
      ? `<p class="me-sub">${fmt(total)} 条帖子里，有 ${fmt(H[rl.peak])} 条发在 ${pad(rl.peak)} 点到 ${pad(rl.peak + 1)} 点之间。</p>`
      : "";
  return mk(
    "me-hours",
    `<h3 class="zh-d big lead">${rl.text}。</h3><div class="txt sup">${sub}</div><div class="dial deco" aria-hidden="true"><svg viewBox="0 0 1000 1000">${svg}</svg></div>`
  );
}

function pageLikes({ me }) {
  if (me.likesGiven == null || me.likesReceived == null) {
    return null;
  }
  if (!me.hasPosts && !me.likesGiven && !me.likesReceived) {
    return null;
  }
  const p = me.people || {};
  const left =
    p.liked != null && p.liked > 0
      ? `<p class="who">你给 ${fmt(p.liked)} 位成员点过赞</p>${dots(p.liked)}`
      : "";
  const right =
    p.likedBy != null && p.likedBy > 0
      ? `<p class="who">${fmt(p.likedBy)} 位成员给你点过赞</p>${dots(p.likedBy)}`
      : "";
  return mk(
    "me-likes",
    `<div class="row"><div class="lead l"><p class="num">${fmt(me.likesGiven)}</p><p class="lab">你点出的赞</p></div><svg viewBox="0 0 1000 400" class="deco" aria-hidden="true"><path class="lk-out" d="M70 200Q500 10 930 200"/><path class="lk-in" d="M930 200Q500 390 70 200"/><circle class="anc" data-dot="a" data-c="sun" cx="70" cy="200" r="20"/><circle class="anc" data-dot="b" data-c="paper" cx="930" cy="200" r="16"/></svg><div class="right sup"><p class="num">${fmt(me.likesReceived)}</p><p class="lab">你收到的赞</p></div><div class="people pl sup">${left}</div><div class="people pr sup">${right}</div></div>`
  );
}

function pageDays(ctx) {
  const { me, ax, visits, st } = ctx;
  const wd = weekdayCounts(visits, ax.launch),
    wmax = Math.max(...wd);
  const tops = wd.filter((v) => v === wmax).length;
  const best =
    wmax > 0 && tops === 1
      ? `<p class="me-sub">星期${WEEKDAYS[wd.indexOf(wmax)]}来得最多。</p>`
      : "";
  const week = `<div class="wd deco" aria-hidden="true">${wd
    .map(
      (v, i) =>
        `<i class="${v === wmax && v > 0 ? "top" : ""}"><b data-h="${wmax ? v / wmax : 0}"></b><span>${WEEKDAYS[i]}</span></i>`
    )
    .join("")}</div>`;
  const months = `<dl class="mo">${monthDays(visits, ax.launch)
    .map(
      (r) =>
        `<div><dt>${r.month} 月</dt><dd>${r.days}<small> / ${r.of} 天</small><i class="bar" data-w="${r.days / r.of}"></i></dd></div>`
    )
    .join("")}</dl>`;
  return mk(
    "me-days",
    `<p class="big lead"><span class="num">${fmt(me.visitDays)}</span><span class="zh-d">天</span></p><div class="txt sup"><p class="me-line">开站以来的 ${ax.today + 1} 天里，你来过 ${fmt(me.visitDays)} 天。</p>${st.len > 1 ? `<p class="me-sub">最长连着来了 ${st.len} 天。</p>` : ""}${best}${week}${months}</div><div class="stems deco" aria-hidden="true">${stemsHtml(ctx, null, true)}</div>`
  );
}

function pageRead({ me }) {
  const rd = me.reading;
  if (!rd || !rd.posts) {
    return null;
  }
  const t = readTime(rd.minutes);
  let busiest = "";
  if (me.weekly) {
    const past = me.weekly.filter((w) => !w.future && w.read);
    if (past.length > 1) {
      const w = past.reduce((a, b) => (b.read > a.read ? b : a));
      busiest = `<p class="me-sub">读得最多的是 ${+w.startsOn.slice(5, 7)} 月 ${+w.startsOn.slice(8, 10)} 日开始的那一周，${fmt(w.read)} 条。</p>`;
    }
  }
  const weeks =
    me.weekly && me.weekly.some((w) => w.read)
      ? weeksHtml(me.weekly, ["read"], "wk-read")
      : "";
  return mk(
    "me-read",
    `<p class="big lead"><span class="num">${fmt(rd.posts)}</span><span class="zh-d">条</span><span class="anc-inline" data-dot="a" data-c="sun"></span></p><div class="txt sup"><p class="me-line">你读过 ${fmt(rd.posts)} 条帖子${t ? `，大约花了 ${t}` : ""}。</p>${busiest}</div>${weeks}`
  );
}

function pagePlace({ me, hues }) {
  const cats = me.cats;
  const lead = me.cat || (cats && cats[0]);
  if (!lead) {
    return null;
  }
  let ring = "",
    list = "";
  if (cats && cats.length) {
    const sum = cats.reduce((a, c) => a + c.topics + c.replies, 0) || 1;
    let acc = 0,
      bl = "",
      anc = "";
    cats.forEach((c) => {
      const share = (c.topics + c.replies) / sum,
        a0 = acc + 0.8,
        a1 = acc + share * 360 - 0.8;
      const on = c.n === lead.n;
      bl += `<path class="blade ${hueClass(hues, c)}${on ? " on" : ""}" d="${sector(500, 500, on ? 250 : 268, on ? 392 : 360, a0, a1)}"/>`;
      if (on && !anc) {
        const [x, y] = arcPt(500, 500, 321, (a0 + a1) / 2);
        anc = `<circle class="anc" data-dot="a" data-c="ink" cx="${x}" cy="${y}" r="18"/>`;
      }
      acc += share * 360;
    });
    ring = `<div class="ring deco" aria-hidden="true"><svg viewBox="0 0 1000 1000">${bl}${anc}</svg></div>`;
    list = `<ul class="mc">${cats
      .slice(0, 5)
      .map(
        (c) =>
          `<li class="${hueClass(hues, c)}"><b><i class="chip"></i>${esc(c.n)}</b><span>${fmt(c.topics)} 主题</span><span>${fmt(c.replies)} 回复</span></li>`
      )
      .join("")}</ul>`;
  }
  const line = me.cat
    ? `你的 ${fmt(me.topics)} 个主题里，有 ${fmt(me.cat.v)} 个发在这里。`
    : `你在这里发了 ${fmt(lead.topics + lead.replies)} 条帖子。`;
  const dot = ring
    ? ""
    : '<span class="anc-inline" data-dot="a" data-c="sun"></span>';
  return mk(
    "me-place",
    `<p class="zh-d big lead">${esc(lead.n)}${dot}</p><div class="txt sup"><p class="me-line">${line}</p>${list}</div>${ring}`
  );
}

function pageLevel({ me }) {
  const L = me.level;
  if (!L) {
    return null;
  }
  const ev = me.events || 0;
  let ladder = "";
  if (L.count && L.number != null && L.number < L.count) {
    ladder = `<div class="ladder deco" aria-hidden="true">${Array.from(
      { length: L.count },
      (_, i) =>
        `<i class="${i === L.number ? "me" : i < L.number ? "past" : ""}" data-h="${(i + 1) / L.count}">${i === L.number ? `<b class="anc-h" data-dot="a" data-c="sun"></b><span>${esc(L.name)}</span>` : ""}</i>`
    ).join("")}</div>`;
  }
  const of =
    L.count && L.number != null
      ? `<p class="me-sub">一共 ${L.count} 级，你在第 ${L.number + 1} 级。</p>`
      : "";
  return mk(
    "me-level",
    `<p class="num big lead">${esc(L.name)}${ladder ? "" : '<span class="anc-inline" data-dot="a" data-c="sun"></span>'}</p>${ladder}<div class="txt sup"><p class="me-line">你现在是 ${esc(L.name)}。</p>${of}${ev ? `<p class="me-sub">你把 ${fmt(ev)} 个官方活动加进了自己的日历。</p><div class="ev-dots" aria-hidden="true">${"<i></i>".repeat(Math.min(ev, 24))}</div>` : ""}</div>`
  );
}

/* Your O: a ring drawn only from your own year. One stem per day, lit on the days you came;
   a dot per topic and reply in the week it was posted; your categories inside. */
function pageO(ctx) {
  const { me, ax, visits, st } = ctx;
  const days = ax.days;
  let svg = "";
  for (let i = 0; i < days; i++) {
    const a = (i / days) * 360;
    const state = i > ax.today ? "future" : visits[i] ? "on" : "off";
    const len = state === "on" ? 64 : state === "off" ? 22 : 10;
    const [x1, y1] = arcPt(500, 500, 404, a),
      [x2, y2] = arcPt(500, 500, 404 + len, a);
    const streak = st.len > 1 && i >= st.start && i <= st.end ? " streak" : "";
    svg += `<line class="od ${state}${streak}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }
  if (me.weekly) {
    me.weekly.forEach((w, k) => {
      if (w.future) {
        return;
      }
      const d0 = k * 7,
        d1 = Math.min(days, d0 + 7);
      const put = (n, r, cls, size) => {
        const shown = Math.min(n, 14);
        for (let j = 0; j < shown; j++) {
          const a = ((d0 + ((j + 0.5) / shown) * (d1 - d0)) / days) * 360;
          const [x, y] = arcPt(500, 500, r, a);
          svg += `<circle class="${cls}" cx="${x}" cy="${y}" r="${size}"/>`;
        }
      };
      put(w.topics, 366, "ot", 9);
      put(w.replies, 336, "or", 5.5);
    });
  }
  if (me.cats && me.cats.length) {
    const sum = me.cats.reduce((a, c) => a + c.topics + c.replies, 0) || 1;
    let acc = 0;
    me.cats.forEach((c, i) => {
      const span = ((c.topics + c.replies) / sum) * 360;
      svg += `<path class="oc oc-${Math.min(i, 3)}" d="${sector(500, 500, 262, 292, acc + 1.2, acc + span - 1.2)}"/>`;
      acc += span;
    });
  }
  const [tx, ty] = arcPt(500, 500, 404 + 64 + 34, (ax.today / days) * 360);
  svg += `<circle class="anc" data-dot="a" data-c="ink" cx="${tx}" cy="${ty}" r="20"/><circle class="anc" data-dot="b" data-c="paper" cx="500" cy="${500 - 404 - 34}" r="16"/><text class="o-year" x="500" y="540" text-anchor="middle">${me.year}</text>`;
  const facts = me.hasPosts
    ? [
        ["主题", fmt(me.topics)],
        ["回复", fmt(me.replies)],
        ["收到的赞", fmt(me.likesReceived)],
        ["来过", `${fmt(me.visitDays)} 天`],
        ["读过", me.reading ? `${fmt(me.reading.posts)} 条` : "—"],
        ["等级", me.level ? esc(me.level.name) : "—"],
      ]
    : [
        ["来过", `${fmt(me.visitDays)} 天`],
        ["读过", me.reading ? `${fmt(me.reading.posts)} 条` : "—"],
        ["点出的赞", fmt(me.likesGiven)],
        ["等级", me.level ? esc(me.level.name) : "—"],
      ];
  return mk(
    "me-o",
    `<h3 class="zh-d title lead">这是你的<br>${me.year}。</h3><div class="ring deco" aria-hidden="true"><svg viewBox="0 0 1000 1000">${svg}</svg></div><dl class="sup">${facts.map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join("")}</dl>`,
    "sun"
  );
}

export function renderMe() {
  $$("main > .me").forEach((n) => n.remove());
  const me = S.me;
  if (!S.revealed || !me) {
    return;
  }
  const ax = S.axis;
  const visits = me.visits.slice(0, ax.today + 1);
  const run = longestRun(visits);
  const st =
    me.streak && me.streak.from && me.streak.to && me.streak.len > 0
      ? {
          len: me.streak.len,
          start: ax.index(me.streak.from),
          end: ax.index(me.streak.to),
        }
      : run;
  const community = hueMap(S.model && S.model.cats ? S.model.cats.rows : []);
  const ctx = {
    me,
    ax,
    visits,
    st,
    hues: personalHueMap(community, me.cats || []),
  };
  const pages = me.hasPosts
    ? [
        pageFirst(ctx),
        pageWords(ctx),
        pageHours(ctx),
        pageLikes(ctx),
        pageDays(ctx),
        pageRead(ctx),
        pagePlace(ctx),
        pageLevel(ctx),
        pageO(ctx),
      ]
    : [
        pageEmpty(ctx),
        pageDays(ctx),
        pageRead(ctx),
        pageLikes(ctx),
        pageLevel(ctx),
        pageO(ctx),
      ];
  const gate = $("#you");
  pages
    .filter(Boolean)
    .reverse()
    .forEach((s) => {
      gate.after(s);
      applyRatios(s);
    });
  const place = $("#me-place .big");
  if (place) {
    place.style.setProperty("--n", [...place.textContent].length);
  }
}
