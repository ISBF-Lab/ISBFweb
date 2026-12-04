import assert from "node:assert/strict";
import test from "node:test";
import { dayAxis, localDate, longestRun } from "../src/lib/calendar.js";
import {
  apportion,
  hueClass,
  hueMap,
  personalHueMap,
} from "../src/lib/palette.js";
import {
  hourWords,
  monthDays,
  readTime,
  rhythmLine,
  weekdayCounts,
} from "../src/lib/personal.js";
import { dotPlan } from "../src/lib/scale.js";
import { waitLabel } from "../src/lib/util.js";

test("one dot is one member while the community is small", () => {
  assert.deepEqual(dotPlan(0, 480), { unit: 1, count: 0 });
  assert.deepEqual(dotPlan(23, 480), { unit: 1, count: 23 });
  assert.deepEqual(dotPlan(480, 480), { unit: 1, count: 480 });
  assert.deepEqual(dotPlan(481, 480), { unit: 2, count: 241 });
  assert.deepEqual(dotPlan(8412, 220), { unit: 50, count: 169 });
  assert.ok(dotPlan(50000, 480).count <= 480);
});

test("the 2026 axis runs from launch to the end of the year in Beijing time", () => {
  const ax = dayAxis({
    launchOn: "2026-10-04",
    endsOn: "2027-01-01",
    asOf: "2026-12-03T10:00:00Z",
    timeZone: "Asia/Shanghai",
  });
  assert.equal(ax.days, 89);
  assert.equal(ax.today, 60);
  assert.equal(ax.label(0), "10.04");
  assert.equal(ax.index("2026-11-22"), 49);
  assert.ok(ax.isMonthStart(28));
});

test("local dates follow the edition time zone at the year boundary", () => {
  assert.equal(
    localDate("2025-12-31T16:30:00Z", "Asia/Shanghai"),
    "2026-01-01"
  );
  assert.equal(
    localDate("2026-12-31T16:30:00Z", "Asia/Shanghai"),
    "2027-01-01"
  );
  const ax = dayAxis({
    launchOn: "2026-10-04",
    endsOn: "2027-01-01",
    asOf: "2026-12-31T16:30:00Z",
    timeZone: "Asia/Shanghai",
  });
  assert.equal(ax.today, 88);
});

test("longest visit streak", () => {
  assert.deepEqual(longestRun([true, true, false, true, true, true, false]), {
    len: 3,
    start: 3,
    end: 5,
  });
  assert.deepEqual(longestRun([false, false]), { len: 0, start: 0, end: -1 });
});

test("category hues follow the community ranking and the viewer reuses them", () => {
  const rows = [
    { n: "日常", slug: "daily" },
    { n: "学习", slug: "learning" },
    { n: "其他", slug: null, other: true },
  ];
  const map = hueMap(rows);
  assert.equal(hueClass(map, rows[0]), "hue-0");
  assert.equal(hueClass(map, rows[1]), "hue-1");
  assert.equal(hueClass(map, rows[2]), "hue-o");
  const mine = personalHueMap(map, [
    { n: "学习", slug: "learning" },
    { n: "组队", slug: "team-up" },
  ]);
  assert.equal(hueClass(mine, { n: "学习", slug: "learning" }), "hue-1");
  assert.equal(hueClass(mine, { n: "组队", slug: "team-up" }), "hue-2");
});

test("apportioned marks add up exactly and skip unknown rows", () => {
  assert.deepEqual(apportion([89, 29], 118), [89, 29]);
  const out = apportion([3, 3, 3], 10);
  assert.equal(
    out.reduce((a, v) => a + v, 0),
    10
  );
  assert.deepEqual(apportion([5, null], 4), [4, 0]);
  assert.deepEqual(apportion([0, 0], 5), [0, 0]);
});

test("weekdays count from the launch date, Monday first", () => {
  // 2026-10-04 is a Sunday.
  const launch = Date.UTC(2026, 9, 4);
  const visits = [true, true, false, false, false, false, false, true];
  assert.deepEqual(weekdayCounts(visits, launch), [1, 0, 0, 0, 0, 0, 2]);
  const months = monthDays(Array(30).fill(true), launch);
  assert.deepEqual(
    months.map((r) => [r.month, r.days, r.of]),
    [
      [10, 28, 28],
      [11, 2, 2],
    ]
  );
});

test("hours read as people say them", () => {
  assert.equal(hourWords(23), "晚上 11 点");
  assert.equal(hourWords(12), "中午 12 点");
  assert.equal(hourWords(7), "早上 7 点");
  assert.equal(hourWords(0), "凌晨 0 点");
  const two = Array(24).fill(0);
  two[21] = 1;
  two[22] = 1;
  assert.equal(rhythmLine(two).text, "你的 2 条帖子都发在晚上");
  const one = Array(24).fill(0);
  one[9] = 1;
  assert.equal(rhythmLine(one).text, "那条帖子发在上午 9 点");
  const many = Array(24).fill(0);
  many[22] = 5;
  many[13] = 3;
  assert.deepEqual(rhythmLine(many), {
    text: "你最常在晚上 10 点发帖",
    peak: 22,
  });
  assert.equal(rhythmLine(Array(24).fill(0)), null);
});

test("wait ranges and reading time in words", () => {
  assert.equal(waitLabel(0, 1), "1 小时内");
  assert.equal(waitLabel(1, 24), "1–24 小时");
  assert.equal(waitLabel(24, 72), "1–3 天");
  assert.equal(waitLabel(72, null), "3 天以上");
  assert.equal(waitLabel(24, null), "1 天以上");
  assert.equal(readTime(46), "46 分钟");
  assert.equal(readTime(752), "13 小时");
});
