// Derived views of the viewer's own data. Everything here is computed from me.json; nothing
// is estimated.

const DAY_MS = 864e5;
export const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

/** Visit days per weekday, Monday first. `visits[i]` is day i counted from the launch date. */
export function weekdayCounts(visits, launchMs) {
  const out = [0, 0, 0, 0, 0, 0, 0];
  const first = (new Date(launchMs).getUTCDay() + 6) % 7;
  visits.forEach((on, i) => {
    if (on) {
      out[(first + i) % 7]++;
    }
  });
  return out;
}

/** Visit days per calendar month, with the number of days the month had on the axis so far. */
export function monthDays(visits, launchMs) {
  const rows = [];
  visits.forEach((on, i) => {
    const m = new Date(launchMs + i * DAY_MS).getUTCMonth() + 1;
    let row = rows[rows.length - 1];
    if (!row || row.month !== m) {
      row = { month: m, days: 0, of: 0 };
      rows.push(row);
    }
    row.of++;
    if (on) {
      row.days++;
    }
  });
  return rows;
}

export function periodOf(h) {
  if (h < 6) {
    return "凌晨";
  }
  if (h < 9) {
    return "早上";
  }
  if (h < 12) {
    return "上午";
  }
  if (h < 14) {
    return "中午";
  }
  if (h < 18) {
    return "下午";
  }
  return "晚上";
}

/** 23 → "晚上 11 点", 12 → "中午 12 点", 13 → "中午 1 点", 7 → "早上 7 点". */
export function hourWords(h) {
  const n = h > 12 ? h - 12 : h;
  return `${periodOf(h)} ${n} 点`;
}

/** The headline for the viewer's posting hours, worded for what the counts actually show. */
export function rhythmLine(hours) {
  const total = hours.reduce((a, v) => a + v, 0);
  if (!total) {
    return null;
  }
  const lit = hours.map((v, h) => [v, h]).filter(([v]) => v > 0);
  if (total === 1) {
    return { text: `那条帖子发在${hourWords(lit[0][1])}`, peak: lit[0][1] };
  }
  const periods = new Map();
  lit.forEach(([v, h]) =>
    periods.set(periodOf(h), (periods.get(periodOf(h)) || 0) + v)
  );
  const max = Math.max(...lit.map(([v]) => v));
  const tops = lit.filter(([v]) => v === max);
  if (periods.size === 1) {
    return {
      text: `你的 ${total} 条帖子都发在${[...periods.keys()][0]}`,
      peak: tops[0][1],
    };
  }
  if (tops.length === 1) {
    return { text: `你最常在${hourWords(tops[0][1])}发帖`, peak: tops[0][1] };
  }
  const best = [...periods.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const peak = tops.find(([, h]) => periodOf(h) === best) || tops[0];
  return { text: `你最常在${best}发帖`, peak: peak[1] };
}

export function readTime(minutes) {
  if (minutes == null) {
    return null;
  }
  return minutes < 90 ? `${minutes} 分钟` : `${Math.round(minutes / 60)} 小时`;
}
