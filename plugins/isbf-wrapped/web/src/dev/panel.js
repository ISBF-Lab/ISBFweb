// Development-only fixture switcher (never bundled into the production build).
import { S } from "../state.js";

const OPTIONS = {
  fixture: ["one", "launch", "open", "fail"],
  me: ["ok", "light", "empty", "error", "rate"],
};

export function mount({ rebuild }) {
  const q = new URLSearchParams(location.search);
  const box = document.createElement("nav");
  box.className = "dev-panel";
  box.setAttribute("aria-label", "开发面板");
  const link = (key, value) => {
    const next = new URLSearchParams(q);
    next.set(key, value);
    const current = (q.get(key) || OPTIONS[key][0]) === value;
    return `<a href="?${next}"${current ? ' aria-current="true"' : ""}>${value}</a>`;
  };
  box.innerHTML =
    Object.keys(OPTIONS)
      .map(
        (key) =>
          `<span>${key}: ${OPTIONS[key].map((v) => link(key, v)).join(" ")}</span>`
      )
      .join("") + '<button type="button" data-rm>减弱动效</button>';
  document.body.appendChild(box);
  box.querySelector("[data-rm]").addEventListener("click", (e) => {
    S.rmForce = !S.rmForce;
    e.currentTarget.setAttribute("aria-pressed", String(S.rmForce));
    rebuild();
  });
  const css = document.createElement("style");
  css.textContent =
    ".dev-panel{position:fixed;z-index:80;right:12px;bottom:12px;display:flex;gap:12px;padding:8px 10px;background:#1b1b1a;color:#f4f4ed;border:1px solid rgba(244,244,237,.26);font:12px/1.4 system-ui}.dev-panel a{color:#a9d6f8}.dev-panel a[aria-current]{color:#f4f4ed;font-weight:700}.dev-panel button{color:inherit}";
  document.head.appendChild(css);
}
