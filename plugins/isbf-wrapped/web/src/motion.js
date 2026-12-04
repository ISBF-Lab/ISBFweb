import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { $, $$, clamp, fmt, lerp, pct } from "./lib/util.js";
import { DIR } from "./motif/director.js";
import { ORIGIN } from "./motif/mark-paths.js";
import {
  drawBlades,
  drawField,
  field,
  orbState,
  poseVars,
  setReadout,
} from "./render.js";
import { isPort, rm, S, viewW } from "./state.js";

gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin, CustomEase);
CustomEase.create("wrapOut", "M0,0 C0.16,1 0.3,1 1,1");
ScrollTrigger.config({ ignoreMobileResize: true });

let ctx = null;

/** Builds every scroll animation inside one context so data changes and resizes can rebuild. */
export function setup() {
  const RM = rm(),
    P = isPort();
  ctx = gsap.context(() => {
    buildOne(RM);
    if (S.model) {
      buildDay(RM);
      buildData(RM);
    }
    buildLog(RM, P);
    buildGate(RM);
    buildMe(RM);
    buildEnd(RM);
  });
  ScrollTrigger.sort();
  ScrollTrigger.refresh();
}

export function teardown() {
  if (ctx) {
    ctx.revert();
  }
  ctx = null;
}

/** The hero entrance runs once, on load. */
export function intro() {
  S.introDone = true;
  if (rm()) {
    DIR.scale = 1;
    return;
  }
  const sec = $("#one");
  const tl = gsap.timeline({ defaults: { ease: "wrapOut" } });
  $$(".mark-one", sec).forEach((m) => {
    tl.from(
      $$(".mk-fig > :not(.mk-dot)", m),
      {
        rotation: (i) => -78 + (i % 4) * 11,
        svgOrigin: ORIGIN,
        opacity: 0,
        duration: 1.3,
        stagger: { amount: 0.42, ease: "power2.out" },
      },
      0
    );
  });
  tl.fromTo(
    DIR,
    { scale: 0 },
    { scale: 1, duration: 0.75, ease: "back.out(2.2)" },
    0.7
  );
  const split = new SplitText($$(".one-big .t", sec), {
    type: "chars",
    mask: "chars",
  });
  tl.from(
    split.chars,
    {
      yPercent: 110,
      duration: 1,
      stagger: { amount: 0.32, ease: "power1.in" },
      onComplete: () => split.revert(),
    },
    0.1
  );
  tl.from(
    $$(".one-fade", sec),
    {
      opacity: 0,
      y: 14,
      duration: 0.8,
      stagger: { amount: 0.24, ease: "power1.in" },
    },
    0.55
  );
}

function buildOne(RM) {
  if (RM) {
    return;
  }
  const sec = $("#one");
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: sec,
      start: "top top",
      end: "bottom bottom",
      scrub: 0.6,
    },
  });
  $$(".mark-one", sec).forEach((m) => {
    const all = $(".mk-all", m);
    tl.to(
      all,
      { rotation: 16, svgOrigin: ORIGIN, ease: "none", duration: 0.42 },
      0
    )
      .to(
        all,
        {
          rotation: 180,
          svgOrigin: ORIGIN,
          ease: "power2.inOut",
          duration: 0.3,
        },
        0.42
      )
      .to(
        $(".mk-a", m),
        { x: -170, y: 110, ease: "power2.in", duration: 0.26 },
        0.72
      )
      .to(
        $(".mk-b", m),
        { x: 170, y: -110, ease: "power2.in", duration: 0.26 },
        0.72
      )
      .to(
        $$(".mk-fig > :not(.mk-dot)", m),
        { opacity: 0, ease: "power1.in", duration: 0.2 },
        0.76
      );
  });
  tl.to(
    $$(".one-fade", sec),
    { opacity: 0, y: -18, duration: 0.14, stagger: { amount: 0.04 } },
    0.74
  ).to(
    $$(".one-big", sec),
    { yPercent: -14, opacity: 0, duration: 0.2, ease: "power2.in" },
    0.76
  );
}

function buildDay(RM) {
  const sec = $("#day");
  const counters = $$("[data-count]", sec).filter(
      (c) => c.dataset.count !== ""
    ),
    dots = $$(".launch-dot", sec);
  if (RM) {
    dots.forEach((c) =>
      gsap.set(c, { attr: { cx: c.dataset.tx, cy: c.dataset.ty } })
    );
    return;
  }
  const cp = { p: 0 };
  gsap
    .timeline({
      scrollTrigger: {
        trigger: sec,
        start: "top bottom",
        end: "top top",
        scrub: 0.6,
      },
    })
    .from(
      $$(".day-date .mask > span", sec),
      {
        yPercent: (i) => (i % 2 ? -1 : 1) * 115,
        ease: "power3.out",
        duration: 0.9,
        stagger: { amount: 0.3, ease: "power1.out" },
      },
      0.1
    )
    .from("#dayRule", { scaleX: 0, duration: 0.7, ease: "power2.inOut" }, 0.15)
    .from(
      $$(".day-copy > :not(.note)", sec),
      {
        opacity: 0,
        y: 26,
        duration: 0.5,
        ease: "power2.out",
        stagger: { amount: 0.25, ease: "power1.in" },
      },
      0.45
    )
    .fromTo(
      cp,
      { p: 0 },
      {
        p: 1,
        duration: 0.5,
        ease: "power1.out",
        onUpdate: () =>
          counters.forEach(
            (c) => (c.textContent = fmt(+c.dataset.count * cp.p))
          ),
      },
      0.5
    );
  if (dots.length) {
    gsap
      .timeline({
        scrollTrigger: {
          trigger: sec,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.6,
        },
      })
      .fromTo(
        dots,
        {
          attr: { cx: (i, c) => c.dataset.sx, cy: (i, c) => c.dataset.sy },
          opacity: 0,
        },
        {
          attr: { cx: (i, c) => c.dataset.tx, cy: (i, c) => c.dataset.ty },
          opacity: 1,
          duration: 0.32,
          ease: "power2.inOut",
          stagger: { amount: 0.14, ease: "power1.in" },
        },
        0.04
      )
      .to({}, { duration: 0.5 });
  }
}

function buildLog(RM, P) {
  const sec = $("#log");
  if (P || RM) {
    const rules = $$(".log-entry .rule", sec);
    if (RM) {
      gsap.set(rules, { scaleX: 1 });
      return;
    }
    rules.forEach((r) =>
      gsap.to(r, {
        scaleX: 1,
        duration: 0.7,
        ease: "power2.out",
        scrollTrigger: {
          trigger: r.parentElement,
          start: "top 82%",
          toggleActions: "play none none reverse",
        },
      })
    );
    return;
  }
  const track = $("#logTrack"),
    geo = track._geo,
    cur = $("#logCursor circle"),
    readEl = $("#logReadout");
  const vw = viewW(),
    dist = geo.W - vw,
    band = $(".log-band", track);
  const lc = $("#logCursor").getBoundingClientRect();
  $("#logCursor").setAttribute("viewBox", `0 0 ${lc.width} ${lc.height}`);
  const s = geo.samples;
  const bandY = (x) => {
    let lo = 0,
      hi = s.length - 1;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (s[mid][0] < x) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const a = s[lo],
      b = s[hi];
    return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0] || 1)));
  };
  const ax = S.axis;
  const place = () => {
    const x = -gsap.getProperty(track, "x") + vw * 0.5;
    cur.setAttribute("cx", vw * 0.5);
    cur.setAttribute("cy", bandY(x));
    let k = 0;
    while (k < s.length - 1 && s[k][0] < x) {
      k++;
    }
    gsap.set(band, { drawSVG: `0% ${(k / (s.length - 1)) * 100}%` });
    const day = clamp(Math.round((x - geo.padL) / geo.dayW), 0, ax.days - 1);
    const html =
      x < geo.padL - geo.dayW
        ? `<b>${ax.label(0)}</b><span>上线前</span>`
        : `<b>${ax.label(day)}</b><span>第 ${day + 1} 天</span>`;
    if (readEl._t !== html) {
      readEl.innerHTML = html;
      readEl._t = html;
    }
  };
  const tl = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: sec,
      start: "top top",
      end: "bottom bottom",
      scrub: 0.5,
    },
    onUpdate: place,
  });
  tl.fromTo(track, { x: 0 }, { x: -dist, duration: 1, force3D: false }, 0);
  const rels = $$(".log-rel:not(.minor)", track);
  $$(".log-label", track).forEach((lab, k) => {
    const at = (+lab.dataset.x - vw * 0.62) / dist;
    if (at <= 0) {
      return;
    }
    tl.from(
      rels[k],
      { attr: { y2: geo.base }, duration: 0.03, ease: "power2.out" },
      Math.min(0.97, at)
    ).from(
      lab,
      { opacity: 0, y: 14, duration: 0.03, ease: "power2.out" },
      Math.min(0.97, at + 0.008)
    );
  });
  place();
}

function buildData(RM) {
  const sec = $("#data"),
    orb = $("#orb"),
    os = $("#orbSvg");
  const panels = ["#pPeople", "#pRhythm", "#pSpaces", "#pReply"].map((s) =>
    $(s)
  );
  const ring = $(".o-ring", os),
    ticks = $$(".o-ticks > *", os),
    bins = $$(".o-bin", os),
    hand = $(".o-handg", os),
    blades = $(".blades", os);
  const reads = $$(".o-read-v, .o-read-l", os);
  const A = {
    people: $(".people-a", os),
    hand: $(".hand-a", os),
    ba: $(".blade-a", os),
    bb: $(".blade-b", os),
    ra: $(".reply-a"),
    rb: $(".reply-b"),
  };
  const m = S.model,
    H = orbState.hours;
  const peakDeg = H && H.peak ? ((H.peak.i + 0.5) * 360) / H.n : 0;
  if (RM) {
    const apply = (i) => {
      panels.forEach((p, k) => gsap.set(p, { autoAlpha: k === i ? 1 : 0 }));
      gsap.set(orb, {
        ...poseVars(Math.min(i, 2)),
        autoAlpha: i === 3 ? 0 : 1,
      });
      Object.assign(field, { p: 1, c: i ? 1 : 0, fade: i ? 1 : 0 });
      drawField();
      gsap.set(ring, { drawSVG: i ? "0% 100%" : "0% 0%" });
      gsap.set([...ticks, ...bins, hand, ...reads], {
        autoAlpha: i === 1 ? 1 : 0,
      });
      gsap.set(blades, { autoAlpha: i === 2 ? 1 : 0 });
      drawBlades(1, 0);
      const on = {
        people: i === 0,
        hand: i === 1,
        ba: i === 2,
        bb: i === 2,
        ra: i === 3,
        rb: i === 3,
      };
      Object.entries(A).forEach(
        ([k, n]) => n && n.setAttribute("data-o", on[k] ? 1 : 0)
      );
      const band = $$(".band-solid, .band-rest, .med-arc");
      if (band.length) {
        gsap.set(band, { autoAlpha: i === 3 ? 1 : 0 });
      }
      gsap.set(hand, { rotation: peakDeg, svgOrigin: "500 500" });
      setReadout(i === 1 && H ? peakDeg : null);
    };
    apply(0);
    ScrollTrigger.create({
      trigger: sec,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => apply(Math.min(3, Math.floor(self.progress * 4))),
    });
    return;
  }
  Object.assign(field, { p: 0, c: 0, fade: 0 });
  drawField();
  gsap.set(orb, poseVars(0));
  gsap.set(panels.slice(1), { autoAlpha: 0 });
  gsap.set(ring, { drawSVG: "0% 0%" });
  gsap.set([...ticks, hand, ...reads], { autoAlpha: 0 });
  gsap.set(blades, { autoAlpha: 0 });
  gsap.set(bins, {
    attr: { x2: (i, b) => b.dataset.x1, y2: (i, b) => b.dataset.y1 },
  });
  const drawn = $$(".band-solid, .med-arc");
  if (drawn.length) {
    gsap.set(drawn, { drawSVG: "0% 0%" });
  }
  gsap.set(".band-rest", { autoAlpha: 0 });
  const bladeP = { open: 0, collapse: 0 },
    handP = { a: 0 },
    counters = { pct: { v: 0 }, likes: { v: 0 } };
  drawBlades(0, 0);

  const tl = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: sec,
      start: "top top",
      end: "bottom bottom",
      scrub: 0.6,
    },
  });
  const setO = (n, v, at, dur = 0.1) => {
    if (n) {
      tl.to(n, { attr: { "data-o": v }, duration: dur }, at);
    }
  };
  /* 04 members arrive and settle into the ring */
  tl.to(
    field,
    { p: 1, duration: 0.62, ease: "power1.inOut", onUpdate: drawField },
    0.02
  )
    .to({}, { duration: 0.2 }, 0.64)
    /* 04 → 05 they collapse onto the circle, which becomes the dial */
    .to(
      field,
      { c: 1, duration: 0.16, ease: "power2.in", onUpdate: drawField },
      0.8
    )
    .to(
      ring,
      { drawSVG: "0% 100%", duration: 0.16, ease: "power2.inOut" },
      0.84
    )
    .to(
      panels[0],
      { autoAlpha: 0, y: -24, duration: 0.08, ease: "power1.in" },
      0.9
    )
    .to(orb, { ...poseVars(1), duration: 0.3, ease: "power2.inOut" }, 0.88)
    .to(field, { fade: 1, duration: 0.12, onUpdate: drawField }, 1.0)
    .fromTo(
      panels[1],
      { autoAlpha: 0, y: 28 },
      { autoAlpha: 1, y: 0, duration: 0.12, ease: "power2.out" },
      1.02
    )
    .to(ticks, { autoAlpha: 1, duration: 0.1, stagger: { amount: 0.1 } }, 1.06)
    .to(hand, { autoAlpha: 1, duration: 0.06 }, 1.16)
    .to(reads, { autoAlpha: 1, duration: 0.06 }, 1.3)
    .to(reads, { autoAlpha: 0, duration: 0.06 }, 1.86);
  setO(A.people, 0, 1.06, 0.12);
  setO(A.hand, 1, 1.06, 0.12);
  if (bins.length) {
    tl.fromTo(
      bins,
      { attr: { x2: (i, b) => b.dataset.x1, y2: (i, b) => b.dataset.y1 } },
      {
        attr: { x2: (i, b) => b.dataset.ex, y2: (i, b) => b.dataset.ey },
        duration: 0.1,
        ease: "power2.out",
        stagger: { amount: 0.18, ease: "power1.in" },
      },
      1.16
    );
  }
  tl.to(
    handP,
    {
      a: 360,
      duration: 0.5,
      onUpdate: () => {
        gsap.set(hand, { rotation: handP.a, svgOrigin: "500 500" });
        setReadout(handP.a > 0.5 ? Math.min(handP.a, 359) : null);
      },
    },
    1.32
  );
  if ($(".spark-line")) {
    tl.fromTo(
      ".spark-line",
      { drawSVG: "0% 0%" },
      { drawSVG: "0% 100%", duration: 0.3 },
      1.34
    );
  }
  if ($(".spark-end")) {
    tl.fromTo(
      ".spark-end",
      { opacity: 0 },
      { opacity: 1, duration: 0.03 },
      1.63
    );
  }
  /* 05 → 06 the dial leaves and the ring opens as category blades */
  tl.to(
    panels[1],
    { autoAlpha: 0, y: -24, duration: 0.08, ease: "power1.in" },
    1.88
  );
  if (bins.length) {
    tl.to(
      bins,
      {
        attr: { x2: (i, b) => b.dataset.x1, y2: (i, b) => b.dataset.y1 },
        duration: 0.1,
        ease: "power1.in",
      },
      1.86
    );
  }
  tl.to([...ticks, hand], { autoAlpha: 0, duration: 0.08 }, 1.9)
    .to(orb, { ...poseVars(2), duration: 0.3, ease: "power2.inOut" }, 1.88)
    .to(blades, { autoAlpha: 1, duration: 0.04 }, 2.0)
    .fromTo(
      blades,
      { rotation: -40, svgOrigin: "500 500" },
      { rotation: 0, svgOrigin: "500 500", duration: 0.4, ease: "power3.out" },
      2.02
    )
    .to(
      bladeP,
      {
        open: 1,
        duration: 0.4,
        ease: "power3.out",
        onUpdate: () => drawBlades(bladeP.open, bladeP.collapse),
      },
      2.02
    )
    .fromTo(
      panels[2],
      { autoAlpha: 0, y: 28 },
      { autoAlpha: 1, y: 0, duration: 0.12, ease: "power2.out" },
      2.04
    );
  const wall = $$("#psWall i");
  if (wall.length) {
    tl.fromTo(
      wall,
      { scaleY: 0 },
      {
        scaleY: 1,
        duration: 0.22,
        ease: "power2.out",
        stagger: { amount: 0.22, ease: "power1.in" },
      },
      2.1
    );
  }
  const units = $$("#psFacts .units");
  if (units.length) {
    tl.fromTo(units, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.1 }, 2.3);
  }
  setO(A.hand, 0, 1.96, 0.1);
  setO(A.ba, 1, 2.0, 0.1);
  setO(A.bb, 1, 2.0, 0.1);
  /* 06 → 07 blades collapse, the dots leave the ring and a band joins them */
  tl.to(
    bladeP,
    {
      collapse: 1,
      duration: 0.12,
      ease: "power2.in",
      onUpdate: () => drawBlades(bladeP.open, bladeP.collapse),
    },
    2.84
  )
    .to(
      panels[2],
      { autoAlpha: 0, y: -24, duration: 0.08, ease: "power1.in" },
      2.88
    )
    .to(
      orb,
      {
        autoAlpha: 0,
        scale: () => poseVars(2).scale * 0.82,
        duration: 0.14,
        ease: "power2.in",
      },
      2.94
    );
  setO(A.ba, 0, 2.96, 0.16);
  setO(A.bb, 0, 2.96, 0.16);
  setO(A.ra, 1, 2.96, 0.16);
  setO(A.rb, 1, 2.96, 0.16);
  tl.fromTo(
    panels[3],
    { autoAlpha: 0, y: 28 },
    { autoAlpha: 1, y: 0, duration: 0.12, ease: "power2.out" },
    3.06
  );
  if (m.replyRate != null) {
    tl.fromTo(
      counters.pct,
      { v: 0 },
      {
        v: m.replyRate,
        duration: 0.3,
        ease: "power2.out",
        onUpdate: () => ($("#prePct").textContent = pct(counters.pct.v)),
      },
      3.08
    );
  }
  const answered = $$("#preLattice i.on");
  if (answered.length) {
    tl.fromTo(
      answered,
      {
        backgroundColor: "rgba(134,195,245,0)",
        boxShadow: "inset 0 0 0 1.5px rgba(139,140,132,1)",
      },
      {
        backgroundColor: "rgba(134,195,245,1)",
        boxShadow: "inset 0 0 0 0px rgba(139,140,132,0)",
        duration: 0.04,
        stagger: { amount: 0.26 },
      },
      3.08
    );
  }
  const wbars = $$("#preWaits .w-bar");
  if (wbars.length) {
    tl.fromTo(
      wbars,
      { scaleY: 0, transformOrigin: "50% 100%" },
      {
        scaleY: 1,
        duration: 0.16,
        ease: "power2.out",
        stagger: { amount: 0.1, ease: "power1.in" },
      },
      3.3
    ).fromTo(
      "#preWaits .w-v",
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 0.08 },
      3.42
    );
  }
  if ($(".band-solid")) {
    tl.to(
      ".band-solid",
      { drawSVG: "0% 100%", duration: 0.32, ease: "power1.inOut" },
      3.12
    );
  }
  tl.to(".band-rest", { autoAlpha: 1, duration: 0.08 }, 3.42);
  if ($(".med-arc")) {
    tl.to(
      ".med-arc",
      { drawSVG: "0% 100%", duration: 0.2, ease: "power2.out" },
      3.4
    );
  }
  if (m.likes != null) {
    tl.fromTo(
      counters.likes,
      { v: 0 },
      {
        v: m.likes,
        duration: 0.24,
        ease: "power2.out",
        onUpdate: () =>
          ($("#preLikes").innerHTML =
            `${fmt(counters.likes.v)}<small>次</small>`),
      },
      3.5
    );
  }
  tl.to({}, { duration: 0.26 }, 3.74);
}

function buildGate(RM) {
  if (RM) {
    return;
  }
  gsap.to("#gateRing .g-orbit", {
    rotation: 34,
    svgOrigin: "200 200",
    ease: "none",
    scrollTrigger: {
      trigger: "#you",
      start: "top bottom",
      end: "bottom bottom",
      scrub: 0.6,
    },
  });
}

function buildMe(RM) {
  if (RM) {
    return;
  }
  $$("main > .me").forEach((sec) => {
    const lead = $$(".lead", sec),
      sup = $$(".sup", sec),
      deco = $$(".deco", sec);
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: sec,
        start: "top 62%",
        toggleActions: "play none none reverse",
      },
      defaults: { ease: "wrapOut" },
    });
    if (lead.length) {
      tl.from(lead, { y: 28, opacity: 0, duration: 0.8 }, 0);
    }
    if (sup.length) {
      tl.from(
        sup,
        {
          y: 16,
          opacity: 0,
          duration: 0.7,
          stagger: { amount: 0.12, ease: "power1.in" },
        },
        0.08
      );
    }
    if (deco.length) {
      tl.from(deco, { opacity: 0, duration: 0.6, ease: "power1.out" }, 0.16);
    }
    const st = $$(".stems i", sec);
    if (st.length) {
      gsap.from(st, {
        scaleY: 0,
        transformOrigin: "50% 100%",
        ease: "power2.out",
        stagger: { amount: 0.5 },
        scrollTrigger: {
          trigger: sec,
          start: "top 80%",
          end: "top 10%",
          scrub: 0.6,
        },
      });
    }
    const grow = $$(".wk b, .wd b, .ladder i", sec);
    if (grow.length) {
      tl.from(
        grow,
        {
          scaleY: 0,
          duration: 0.6,
          ease: "power2.out",
          stagger: { amount: 0.36, ease: "power1.in" },
        },
        0.22
      );
    }
    const rays = $$(".hd-b:not(.zero), .od", sec);
    if (rays.length) {
      tl.from(
        rays,
        {
          drawSVG: "0% 0%",
          duration: 0.5,
          ease: "power2.out",
          stagger: { amount: 0.5, ease: "power1.in" },
        },
        0.18
      );
    }
    const pts = $$(".ppl i, .ot, .or", sec);
    if (pts.length) {
      tl.from(
        pts,
        {
          scale: 0,
          transformOrigin: "50% 50%",
          duration: 0.4,
          ease: "wrapOut",
          stagger: { amount: 0.4, ease: "power1.in" },
        },
        0.34
      );
    }
    const arcs = $$(".lk-out, .lk-in", sec);
    if (arcs.length) {
      gsap.from(arcs, {
        drawSVG: "0% 0%",
        duration: 1,
        ease: "power2.inOut",
        stagger: 0.25,
        scrollTrigger: {
          trigger: sec,
          start: "top 55%",
          toggleActions: "play none none reverse",
        },
      });
    }
  });
}

function buildEnd(RM) {
  if (RM) {
    return;
  }
  const sec = $("#end"),
    m = $(".mark-end", sec);
  gsap
    .timeline({
      scrollTrigger: {
        trigger: sec,
        start: "top bottom",
        end: "top top",
        scrub: 0.6,
      },
    })
    .from(
      $(".mk-all", m),
      { rotation: -180, svgOrigin: ORIGIN, duration: 1, ease: "power2.out" },
      0
    )
    .from(
      $(".mk-a", m),
      { x: -220, y: 120, duration: 0.8, ease: "power2.out" },
      0
    )
    .from(
      $(".mk-b", m),
      { x: 220, y: -120, duration: 0.8, ease: "power2.out" },
      0
    )
    .from(
      $$(".mk-fig > :not(.mk-dot)", m),
      {
        opacity: 0,
        duration: 0.6,
        stagger: { amount: 0.3, ease: "power1.in" },
      },
      0.25
    )
    .from(
      $$(".end-copy > :not(.note)", sec),
      {
        opacity: 0,
        y: 24,
        duration: 0.5,
        ease: "power2.out",
        stagger: { amount: 0.2, ease: "power1.in" },
      },
      0.5
    );
  gsap
    .timeline({
      scrollTrigger: {
        trigger: sec,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.6,
      },
    })
    .from(".end-band", { yPercent: 100, duration: 0.5, ease: "power3.out" }, 0)
    .from("#endYear", { yPercent: 70, duration: 0.5, ease: "power3.out" }, 0.1);
}

export { gsap };
