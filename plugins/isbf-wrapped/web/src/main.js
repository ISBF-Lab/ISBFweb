import "./styles/main.css";
import { ApiError, loadCommunity, reveal } from "./data/api.js";
import { $, $$, wait } from "./lib/util.js";
import { DIR, refreshSections, sizeMotif, tick } from "./motif/director.js";
import { fillMark } from "./motif/mark.js";
import { gsap, intro, setup, teardown } from "./motion.js";
import { AST, render } from "./render.js";
import {
  isPort,
  onSystemMotionChange,
  rm,
  S,
  setAxisFrom,
  viewW,
} from "./state.js";

const CHAPTERS = [
  ["one", "序"],
  ["day", "第一天"],
  ["log", "航海日志"],
  ["data", "成员", 0],
  ["data", "节奏", 1],
  ["data", "空间", 2],
  ["data", "回应", 3],
  ["you", "你的元年"],
  ["end", "下一年"],
];

fillMark($("#brandMark"), false);
$$(".mark-one, .mark-end").forEach((m) => fillMark(m, true));
$$(".nm").forEach((b) => (b.innerHTML = AST));

function rebuild(keepY = true) {
  const y = scrollY;
  teardown();
  render();
  setup();
  refreshSections();
  buildMenu();
  if (keepY) {
    window.scrollTo(
      0,
      Math.min(y, document.documentElement.scrollHeight - innerHeight)
    );
  }
}

/* Chapter menu */
const menu = $("#menu"),
  menuBtn = $("#menuBtn");
function chapterList() {
  return CHAPTERS.filter(([id]) => {
    const s = document.getElementById(id);
    return s && !s.hidden;
  });
}
function buildMenu() {
  $("#menuList").innerHTML = chapterList()
    .map(
      ([id, name, sub]) =>
        `<li><a href="#${id}" data-id="${id}"${sub != null ? ` data-sub="${sub}"` : ""}><b>${name}</b></a></li>`
    )
    .join("");
}
function jumpTo(id, sub) {
  const sec = document.getElementById(id);
  if (!sec) {
    return;
  }
  let top = sec.getBoundingClientRect().top + scrollY;
  if (sub != null) {
    top += (sub / 4 + 0.07) * (sec.offsetHeight - innerHeight);
  }
  window.scrollTo({ top, behavior: rm() ? "auto" : "smooth" });
}
const setMenu = (open) => {
  menu.hidden = !open;
  menuBtn.setAttribute("aria-expanded", String(open));
  (open ? $("#menuList a") : menuBtn)?.focus();
};
menuBtn.addEventListener("click", () => setMenu(menu.hidden));
$("#menuClose").addEventListener("click", () => setMenu(false));
$("#menuList").addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (!a) {
    return;
  }
  e.preventDefault();
  setMenu(false);
  jumpTo(a.dataset.id, a.dataset.sub != null ? +a.dataset.sub : null);
});
$("#brandLink").addEventListener("click", (e) => {
  e.preventDefault();
  jumpTo("one");
});
$(".skip").addEventListener("click", (e) => {
  e.preventDefault();
  $("#one-h").focus();
  jumpTo("one");
});
$("#replay").addEventListener("click", () => jumpTo("one"));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !menu.hidden) {
    setMenu(false);
  }
});

/* Footnote marks: tap the asterisk to unfold a sentence in place */
document.addEventListener("click", (e) => {
  const b = e.target.closest(".nm");
  if (!b) {
    return;
  }
  const n = document.getElementById(b.getAttribute("aria-controls"));
  if (!n) {
    return;
  }
  const open = n.hidden;
  n.hidden = !open;
  b.setAttribute("aria-expanded", String(open));
  if (open && !rm()) {
    gsap.fromTo(
      n,
      { y: 6, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration: 0.32, ease: "wrapOut" }
    );
  }
});

/* The gate: nothing personal is requested before this tap */
const revealBtn = $("#reveal"),
  status = $("#gateStatus"),
  gateRing = $("#gateRing");
function gateIdle(label = "展开我的元年", msg = "") {
  revealBtn.disabled = false;
  revealBtn.textContent = label;
  status.textContent = msg;
}
revealBtn.addEventListener("click", async () => {
  if (S.revealed) {
    const f = $("main > .me");
    if (f) {
      window.scrollTo({
        top: f.getBoundingClientRect().top + scrollY,
        behavior: rm() ? "auto" : "smooth",
      });
    }
    return;
  }
  revealBtn.disabled = true;
  gateRing.classList.add("is-busy");
  status.textContent = "正在计算…";
  try {
    S.me = await reveal();
    S.revealed = true;
  } catch (err) {
    gateRing.classList.remove("is-busy");
    const kind = err instanceof ApiError ? err.kind : "error";
    if (kind === "rate") {
      gateIdle(
        "重试",
        `请求太频繁，${err.retryAfter ? `${err.retryAfter} 秒后` : "稍后"}再试。`
      );
    } else if (kind === "signed-out") {
      gateIdle("重试", "登录已过期，刷新页面重新登录。");
    } else {
      gateIdle("重试", "暂时算不出来，过一会儿再试。");
    }
    return;
  }
  gateRing.classList.remove("is-busy");
  gateIdle("已展开，向下看");
  rebuild();
  const f = $("main > .me");
  if (f) {
    requestAnimationFrame(() =>
      window.scrollTo({
        top: f.getBoundingClientRect().top + scrollY,
        behavior: rm() ? "auto" : "smooth",
      })
    );
  }
});

$("#unavailRetry").addEventListener("click", () => location.reload());

/* Boot: the loader ring follows real progress (fonts, page, data) */
const lf = $("#loaderFill"),
  lm = $("#loaderMsg"),
  lp = { v: 0 };
gsap.set(lf, { drawSVG: "0% 0%" });
const toLoad = (v, msg) => {
  if (msg) {
    lm.textContent = msg;
  }
  return gsap.to(lp, {
    v,
    duration: rm() ? 0 : 0.45,
    ease: "power2.out",
    onUpdate: () => gsap.set(lf, { drawSVG: `0% ${lp.v * 100}%` }),
  });
};

async function boot() {
  toLoad(0.15, "载入字体");
  const data = loadCommunity().then(
    (m) => {
      S.model = m;
    },
    (err) => {
      S.model = null;
      S.loadError = err instanceof ApiError ? err.kind : "invalid"; // eslint-disable-next-line no-console
      console.warn("[wrapped] community data unavailable:", err.message);
    }
  );
  await Promise.race([document.fonts.ready, wait(4000)]);
  toLoad(0.55, "读取数据");
  await data;
  setAxisFrom(S.model);
  await toLoad(1, "就绪");
  lastW = viewW();
  sizeMotif();
  render();
  setup();
  refreshSections();
  buildMenu();
  gsap.ticker.add(tick);
  DIR.scale = rm() ? 1 : 0;
  await wait(rm() ? 0 : 200);
  gsap.to("#loader", {
    autoAlpha: 0,
    duration: rm() ? 0 : 0.5,
    ease: "power1.out",
    onComplete: () => $("#loader").remove(),
  });
  intro();
  document.body.dataset.ready = "1";
}

let lastW = viewW(),
  rT;
const onWidth = () => {
  sizeMotif();
  if (Math.abs(viewW() - lastW) < 2 || document.body.dataset.ready !== "1") {
    return;
  }
  clearTimeout(rT);
  rT = setTimeout(() => {
    lastW = viewW();
    rebuild();
  }, 220);
};
addEventListener("resize", onWidth);
new ResizeObserver(onWidth).observe(document.documentElement);
onSystemMotionChange(() => rebuild());

if (import.meta.env.DEV) {
  import("./dev/panel.js").then((m) => m.mount({ rebuild, isPort }));
}

boot();
