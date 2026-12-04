import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  ContractError,
  normalizeCommunity,
  normalizeMe,
} from "../src/data/contract.js";
import { fmt, pct } from "../src/lib/util.js";

const load = async (name) =>
  JSON.parse(
    await readFile(new URL(`../fixtures/${name}.json`, import.meta.url), "utf8")
  );

test("every fixture satisfies contract v1", async () => {
  for (const name of ["community.one", "community.launch", "community.open"]) {
    assert.ok(normalizeCommunity(await load(name)));
  }
  for (const name of ["me.ok", "me.light", "me.empty"]) {
    assert.ok(normalizeMe(await load(name)));
  }
});

test("a different schema version is rejected, never guessed", async () => {
  const json = await load("community.one");
  assert.throws(
    () => normalizeCommunity({ ...json, version: 2 }),
    ContractError
  );
  assert.throws(
    () => normalizeCommunity({ ...json, schema: "isbf-wrapped.me" }),
    ContractError
  );
  const me = await load("me.ok");
  assert.throws(
    () => normalizeMe({ ...me, visits: { days: 1, map: "yes" } }),
    ContractError
  );
});

test("suppressed values stay null and render as a dash, never 0", async () => {
  const m = normalizeCommunity(await load("community.one"));
  const sup = m.hours.bins.filter((b) => b.sup);
  assert.equal(sup.length, 2);
  for (const b of sup) {
    assert.equal(b.share, null);
    assert.equal(pct(b.share), "—");
  }
  assert.equal(fmt(null), "—");
  assert.equal(m.hours.peak.label, "20–24");
});

test("sections the backend could not compute degrade to null", async () => {
  const json = await load("community.one");
  const m = normalizeCommunity({
    ...json,
    hours: { status: "unavailable" },
    categories: { status: "restricted" },
    calendar: { status: "unavailable" },
  });
  assert.equal(m.hours, null);
  assert.equal(m.cats, null);
  assert.equal(m.calendar.official, null);
});

test("hour bins must cover the day in order", async () => {
  const json = await load("community.one");
  const hours = structuredClone(json.hours);
  hours[2].from = 9;
  assert.throws(() => normalizeCommunity({ ...json, hours }), ContractError);
});

test("the personal payload carries no other member", async () => {
  for (const name of ["me.ok", "me.light", "me.empty"]) {
    const text = JSON.stringify(await load(name));
    assert.doesNotMatch(text, /username|user_id|"title"/);
  }
});

test("a level without a configured name reads as the forum shows it", async () => {
  const me = await load("me.ok");
  assert.deepEqual(
    normalizeMe({ ...me, level: { number: 3, name: "" } }).level,
    { number: 3, name: "LV3", count: null }
  );
  assert.deepEqual(
    normalizeMe({ ...me, level: { number: 0, name: null, count: 6 } }).level,
    { number: 0, name: "LV0", count: 6 }
  );
  assert.equal(normalizeMe({ ...me, level: null }).level, null);
});

test("fields added later are optional: an older payload still reads", async () => {
  const me = await load("me.ok");
  for (const key of [
    "first_post",
    "hours",
    "weekly",
    "reading",
    "people",
    "categories",
  ]) {
    const older = structuredClone(me);
    delete older[key];
    assert.ok(normalizeMe(older), key);
  }
  const old = normalizeMe({ ...me, first_post: { status: "unavailable" } });
  assert.equal(old.firstPost, null);
  const c = await load("community.one");
  const replies = structuredClone(c.replies);
  delete replies.waits;
  delete replies.responders;
  delete replies.topics;
  const m = normalizeCommunity({ ...c, replies });
  assert.equal(m.waits, null);
  assert.equal(m.responders, null);
});

test("wait ranges must be adjacent and only the last may be open", async () => {
  const c = await load("community.one");
  const waits = structuredClone(c.replies.waits);
  waits[2].from = 7;
  assert.throws(
    () => normalizeCommunity({ ...c, replies: { ...c.replies, waits } }),
    ContractError
  );
  const open = structuredClone(c.replies.waits);
  open[1].to = null;
  assert.throws(
    () => normalizeCommunity({ ...c, replies: { ...c.replies, waits: open } }),
    ContractError
  );
});

test("a suppressed wait range stays unknown, never 0", async () => {
  const c = await load("community.launch");
  const waits = structuredClone(c.replies.waits);
  waits[1] = { from: 1, to: 24, topics: null, share: null, suppressed: true };
  const m = normalizeCommunity({ ...c, replies: { ...c.replies, waits } });
  assert.equal(m.waits[1].share, null);
  assert.equal(m.waits[1].sup, true);
  assert.equal(pct(m.waits[1].share), "—");
});

test("personal hours must be 24 counts", async () => {
  const me = await load("me.ok");
  assert.throws(() => normalizeMe({ ...me, hours: [1, 2, 3] }), ContractError);
});
