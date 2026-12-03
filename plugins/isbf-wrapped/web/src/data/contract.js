// Contract v1 between the plugin and this page. The backend must produce exactly these
// shapes (see fixtures/ and docs/wrapped-2026/HANDOFF.md). Anything else is rejected and
// the page shows its unavailable state instead of guessing numbers.

export const COMMUNITY_SCHEMA = "isbf-wrapped.community";
export const ME_SCHEMA = "isbf-wrapped.me";
export const VERSION = 1;

export class ContractError extends Error {}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isInt = (v) => Number.isInteger(v) && v >= 0;
const isShare = (v) => typeof v === "number" && v >= 0 && v <= 1;
const isDate = (v) => typeof v === "string" && DATE.test(v);
const fail = (path, why) => {
  throw new ContractError(`${path}: ${why}`);
};
const need = (cond, path, why = "invalid") => {
  if (!cond) {
    fail(path, why);
  }
};
/** A section the backend could not compute arrives as { status: "unavailable" | "restricted" }. */
const missing = (v) =>
  v == null || (typeof v === "object" && typeof v.status === "string");
const optInt = (v, path) => {
  if (v == null) {
    return null;
  }
  need(isInt(v), path, "expected a non-negative integer or null");
  return v;
};

function header(json, schema) {
  need(json && typeof json === "object", "$", "expected an object");
  need(json.schema === schema, "schema", `expected ${schema}`);
  need(json.version === VERSION, "version", `expected ${VERSION}`);
  need(isInt(json.year), "year");
  need(
    typeof json.as_of === "string" && !Number.isNaN(Date.parse(json.as_of)),
    "as_of",
    "expected an ISO 8601 instant"
  );
  const w = json.window;
  need(w && typeof w.timezone === "string", "window.timezone");
  need(
    isDate(w.launch_on) && isDate(w.ends_on),
    "window",
    "launch_on and ends_on must be YYYY-MM-DD"
  );
  return {
    year: json.year,
    env:
      json.environment === "production"
        ? "production"
        : json.environment || "development",
    asOf: json.as_of,
    window: {
      timeZone: w.timezone,
      launchOn: w.launch_on,
      endsOn: w.ends_on,
      startsOn: w.starts_on || null,
    },
  };
}

export function normalizeCommunity(json) {
  const h = header(json, COMMUNITY_SCHEMA);
  const k = json.min_cell_size;
  need(isInt(k) && k >= 1, "min_cell_size");

  const m = json.members;
  need(m && isInt(m.total), "members.total");
  const c = json.content;
  need(c && isInt(c.topics) && isInt(c.replies), "content");

  const launch = missing(json.launch_day)
    ? null
    : {
        members: optInt(json.launch_day.members, "launch_day.members"),
        topics: optInt(json.launch_day.topics, "launch_day.topics"),
        posts: optInt(json.launch_day.posts, "launch_day.posts"),
      };

  let hours = null;
  if (!missing(json.hours)) {
    need(
      Array.isArray(json.hours) && [6, 12, 24].includes(json.hours.length),
      "hours",
      "expected 6, 12 or 24 bins"
    );
    const n = json.hours.length;
    const bins = json.hours.map((b, i) => {
      need(
        b.from === i * (24 / n) && b.to === (i + 1) * (24 / n),
        `hours[${i}]`,
        "bins must cover the day in order"
      );
      const sup = !!b.suppressed || b.share == null;
      if (!sup) {
        need(isShare(b.share), `hours[${i}].share`);
      }
      return {
        i,
        from: b.from,
        to: b.to,
        label: `${String(b.from).padStart(2, "0")}–${String(b.to).padStart(2, "0")}`,
        share: sup ? null : b.share,
        sup,
      };
    });
    const shown = bins.filter((b) => !b.sup);
    hours = {
      n,
      bins,
      peak: shown.length
        ? shown.reduce((a, b) => (b.share > a.share ? b : a))
        : null,
    };
  }

  let series = null;
  if (!missing(json.series)) {
    need(Array.isArray(json.series) && json.series.length > 0, "series");
    series = json.series.map((p, i) => {
      need(isDate(p.starts_on), `series[${i}].starts_on`);
      return {
        startsOn: p.starts_on,
        v: p.posts == null ? null : optInt(p.posts, `series[${i}].posts`),
        future: !!p.future,
        sup: !!p.suppressed,
      };
    });
  }

  let cats = null;
  if (!missing(json.categories)) {
    const rows = json.categories.rows;
    need(Array.isArray(rows), "categories.rows");
    cats = {
      merged: isInt(json.categories.merged) ? json.categories.merged : 0,
      rows: rows.map((r, i) => {
        need(
          typeof r.name === "string" && r.name.length > 0,
          `categories.rows[${i}].name`
        );
        const sup = !!r.suppressed || r.share == null;
        if (!sup) {
          need(isShare(r.share), `categories.rows[${i}].share`);
        }
        return {
          n: r.name,
          slug: r.slug || null,
          v:
            r.topics == null
              ? null
              : optInt(r.topics, `categories.rows[${i}].topics`),
          share: sup ? null : r.share,
          other: !!r.other,
          sup,
        };
      }),
    };
    if (!cats.rows.length) {
      cats = null;
    }
  }

  const rep = missing(json.replies) ? {} : json.replies;
  const replyRate =
    rep.reply_rate == null
      ? null
      : (need(isShare(rep.reply_rate), "replies.reply_rate"), rep.reply_rate);
  const medianH =
    rep.median_first_reply_hours == null
      ? null
      : (need(
          typeof rep.median_first_reply_hours === "number" &&
            rep.median_first_reply_hours >= 0,
          "replies.median_first_reply_hours"
        ),
        rep.median_first_reply_hours);

  const cal = missing(json.calendar) ? {} : json.calendar;
  const guides = missing(json.guides) ? {} : json.guides;

  return {
    ...h,
    k,
    members: {
      total: m.total,
      joined: optInt(m.joined_in_year, "members.joined_in_year"),
      active30: optInt(m.active_30d, "members.active_30d"),
    },
    launch,
    topics: c.topics,
    replies: c.replies,
    likes: optInt(c.likes, "content.likes"),
    replyRate,
    medianH,
    hours,
    series,
    cats,
    calendar: {
      official: optInt(cal.official_events, "calendar.official_events"),
      added: optInt(cal.added_to_calendar, "calendar.added_to_calendar"),
    },
    guides: optInt(guides.published, "guides.published"),
  };
}

// The forum shows a level without a configured name as "LV<n>".
function levelOf(level) {
  if (!level || typeof level !== "object") {
    return null;
  }
  const number = Number.isInteger(level.number) ? level.number : null;
  const name = typeof level.name === "string" ? level.name.trim() : "";
  if (name) {
    return { number, name };
  }
  return number === null ? null : { number, name: `LV${number}` };
}

export function normalizeMe(json) {
  const h = header(json, ME_SCHEMA);
  need(typeof json.has_posts === "boolean", "has_posts");
  const v = json.visits;
  need(v && isInt(v.days), "visits.days");
  need(
    typeof v.map === "string" && /^[01]*$/.test(v.map),
    "visits.map",
    "expected a string of 0 and 1, one per day from launch_on"
  );
  const st = v.longest_streak || null;
  if (st) {
    need(isInt(st.days), "visits.longest_streak.days");
  }
  if (json.first_post_on != null) {
    need(isDate(json.first_post_on), "first_post_on");
  }
  const likes = json.likes || {};
  return {
    ...h,
    hasPosts: json.has_posts,
    first: json.first_post_on || null,
    topics: optInt(json.topics, "topics") ?? 0,
    replies: optInt(json.replies, "replies") ?? 0,
    likesGiven: optInt(likes.given, "likes.given"),
    likesReceived: optInt(likes.received, "likes.received"),
    visitDays: v.days,
    visits: [...v.map].map((ch) => ch === "1"),
    streak: st
      ? { len: st.days, from: st.from || null, to: st.to || null }
      : null,
    cat:
      json.top_category && typeof json.top_category.name === "string"
        ? {
            n: json.top_category.name,
            slug: json.top_category.slug || null,
            v: optInt(json.top_category.topics, "top_category.topics"),
          }
        : null,
    level: levelOf(json.level),
    events: optInt(
      json.calendar && json.calendar.official_events_added,
      "calendar.official_events_added"
    ),
  };
}
