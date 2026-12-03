import { pad } from "./util.js";

const DAY_MS = 864e5;

/** "YYYY-MM-DD" → UTC midnight epoch ms for that calendar date. */
export const dateMs = (s) =>
  Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));

/** Calendar date of an instant in a time zone, as "YYYY-MM-DD". */
export function localDate(instant, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function localTime(instant, timeZone) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get("hour")}:${get("minute")}`;
}

/**
 * The year's day axis: day 0 is the launch date, `days` runs to the end of the window
 * (exclusive end date) and `today` is the as-of date's index, clamped to the axis.
 */
export function dayAxis({ launchOn, endsOn, asOf, timeZone }) {
  const launch = dateMs(launchOn);
  const days = Math.round((dateMs(endsOn) - launch) / DAY_MS);
  const asOfDate = localDate(asOf, timeZone);
  const today = Math.max(
    0,
    Math.min(days - 1, Math.round((dateMs(asOfDate) - launch) / DAY_MS))
  );
  return {
    launch,
    days,
    today,
    asOfDate,
    index: (s) => Math.round((dateMs(s) - launch) / DAY_MS),
    label: (i) => {
      const d = new Date(launch + i * DAY_MS);
      return `${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())}`;
    },
    month: (i) => new Date(launch + i * DAY_MS).getUTCMonth() + 1,
    isMonthStart: (i) =>
      i === 0 || new Date(launch + i * DAY_MS).getUTCDate() === 1,
  };
}

/** Longest run of `true` values; returns { len, start, end } (indices into the array). */
export function longestRun(bits) {
  let best = 0,
    end = -1,
    run = 0;
  bits.forEach((on, i) => {
    run = on ? run + 1 : 0;
    if (run > best) {
      best = run;
      end = i;
    }
  });
  return { len: best, start: end - best + 1, end };
}
