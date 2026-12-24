import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFirstMonth, firstMonthWindow, longestRun } from "../src/lib/firstmonth/build.ts";

const me = { name: "Ana", handle: "ana", joinedAt: "2026-12-01T10:00:00Z" };
let id = 0;
const it = (source: string, at: string, kind = "track", payload: Record<string, unknown> = {}, title = "t") =>
  ({ id: String(++id), source, kind, title, detail: null, payload, occurredAt: at });
const day = (n: number) => `2026-12-${String(n).padStart(2, "0")}T12:00:00Z`;
const NOW = Date.parse("2026-12-24T12:00:00Z");

test("nothing in the window gives no card", () => {
  assert.equal(buildFirstMonth([], me, NOW), null);
  assert.equal(buildFirstMonth([it("lastfm", "2026-11-20T12:00:00Z")], me, NOW), null);
});

test("window is 30 days at most and never past now", () => {
  assert.equal(firstMonthWindow("2026-12-01T00:00:00Z", Date.parse("2026-12-24T00:00:00Z")).elapsedDays, 23);
  assert.equal(firstMonthWindow("2026-10-01T00:00:00Z", NOW).elapsedDays, 30);
});

test("items after day 30 are left out and the label says first month", () => {
  const d = buildFirstMonth([it("lastfm", "2026-12-05T12:00:00Z"), it("lastfm", "2026-12-06T12:00:00Z"), it("lastfm", "2027-01-20T12:00:00Z")], { ...me, joinedAt: "2026-12-01T00:00:00Z" }, Date.parse("2027-02-01T00:00:00Z"));
  assert.equal(d!.taps, 2);
  assert.equal(d!.label, "FIRST MONTH ON TAP");
  assert.equal(d!.days.length, 30);
});

test("young account is labelled with its real length, never a month or a year", () => {
  const d = buildFirstMonth([it("lastfm", day(20))], me, NOW)!;
  assert.match(d.label, /^FIRST 24 DAYS ON TAP$/);
  assert.equal(buildFirstMonth([it("lastfm", "2026-12-24T09:00:00Z")], { ...me, joinedAt: "2026-12-24T08:00:00Z" }, NOW)!.label, "FIRST DAY ON TAP");
});

test("now-playing rows are not taps", () => {
  const d = buildFirstMonth([it("lastfm", day(5), "nowplaying"), it("lastfm", day(6))], me, NOW)!;
  assert.equal(d.taps, 1);
});

test("nearly empty month: one tap gets the charming line, tiny tier", () => {
  const d = buildFirstMonth([it("chesscom", day(10), "game", { outcome: "win" })], me, NOW)!;
  assert.equal(d.tier, "tiny");
  assert.equal(d.line, "Every streak starts with one tap.");
  assert.match(d.sub, /Dec 10/);
});

test("streak line wins when there are 3 days in a row", () => {
  const d = buildFirstMonth([5, 6, 7, 8].map((n) => it("lastfm", day(n), "track", { artist: "A", track: `s${n}` })), me, NOW)!;
  assert.equal(d.line, "You showed up 4 days in a row.");
  assert.equal(longestRun(new Set(["2026-12-01", "2026-12-02", "2026-12-04"])), 2);
});

test("busy month: tier, best day and sources", () => {
  const items = [];
  for (let n = 2; n <= 22; n++) for (let k = 0; k < 3; k++) items.push(it(k ? "lastfm" : "chesscom", day(n), k ? "track" : "game", { artist: "Band", track: `t${n}${k}`, outcome: "win" }));
  const d = buildFirstMonth(items, me, NOW)!;
  assert.equal(d.tier, "busy");
  assert.equal(d.taps, 63);
  assert.equal(d.sources[0].label, "Music");
  assert.ok(d.best && d.best.n === 3);
  assert.ok(!/year/i.test(d.label + d.line + d.sub));
});

test("the card never carries item titles or anything but counts and the top artist", () => {
  const d = buildFirstMonth([it("letterboxd", day(5), "film", {}, "SECRET FILM"), it("letterboxd", day(9), "film", {}, "SECRET FILM 2")], me, NOW)!;
  assert.ok(!JSON.stringify(d).includes("SECRET"));
});

test("a chess month with no wins never gets a 'won' headline", () => {
  const d = buildFirstMonth([5, 5, 5].map((n) => it("chesscom", day(n), "game", { outcome: "loss" })), me, NOW)!;
  assert.ok(!/won/.test(d.line));
});

test("taps on a 31st calendar day (time zones) are not counted when the squares stop at 30", () => {
  const tz = "Pacific/Honolulu";
  const mk = (at: string) => it("chesscom", at, "game");
  const d = buildFirstMonth([mk("2026-11-02T00:00:00Z"), mk("2026-12-01T18:00:00Z"), mk("2026-11-15T20:00:00Z")], { ...me, joinedAt: "2026-11-01T22:00:00Z" }, Date.parse("2026-12-31T00:00:00Z"), tz)!;
  assert.equal(d.days.reduce((a, x) => a + x.n, 0), d.taps);
  assert.equal(d.taps, 2);
});
