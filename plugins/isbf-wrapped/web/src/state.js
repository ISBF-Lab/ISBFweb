import { dayAxis } from "./lib/calendar.js";

const PORT_Q = "(max-width: 760px), (max-aspect-ratio: 4/5)";
const sysRM = matchMedia("(prefers-reduced-motion: reduce)");

/** Edition defaults; the API's `window` overrides them once data arrives. */
export const EDITION = {
  year: 2026,
  launchOn: "2026-10-04",
  endsOn: "2027-01-01",
  timeZone: "Asia/Shanghai",
};

export const S = {
  model: null, // normalized community.json, or null when unavailable
  loadError: null,
  me: null, // normalized me.json after the viewer reveals it
  meError: null,
  revealed: false,
  rmForce: false, // development panel only
  introDone: false,
  axis: dayAxis({ ...EDITION, asOf: Date.now() }),
};

export const isPort = () => matchMedia(PORT_Q).matches;
/** Layout width without a classic scrollbar; innerWidth includes it and would skew SVG coordinates. */
export const viewW = () => document.documentElement.clientWidth || innerWidth;
export const rm = () => sysRM.matches || S.rmForce;
export const onSystemMotionChange = (fn) =>
  sysRM.addEventListener?.("change", fn);

export function setAxisFrom(model) {
  const w = model
    ? model.window
    : {
        timeZone: EDITION.timeZone,
        launchOn: EDITION.launchOn,
        endsOn: EDITION.endsOn,
      };
  S.axis = dayAxis({
    launchOn: w.launchOn,
    endsOn: w.endsOn,
    asOf: model ? model.asOf : Date.now(),
    timeZone: w.timeZone,
  });
}
