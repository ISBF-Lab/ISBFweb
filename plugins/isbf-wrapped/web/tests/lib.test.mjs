import assert from "node:assert/strict";
import test from "node:test";
import { dayAxis, localDate, longestRun } from "../src/lib/calendar.js";
import { dotPlan } from "../src/lib/scale.js";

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
