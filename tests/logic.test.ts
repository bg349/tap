import { test } from "node:test";
import assert from "node:assert/strict";
import { dayKey, streakFromDays, buildStreaks, milestoneFor as streakMilestone } from "../src/lib/feed/streaks.ts";
import { startOfDay } from "../src/lib/feed/day.ts";
import { milestoneFor, nextMilestone, tapcapLabel } from "../src/lib/tapcap/number.ts";
import { isTapcapOpen, unlockAt, formatCountdown, DROP_HOUR } from "../src/lib/tapcap/schedule.ts";
import { LAYOUT_COUNT, layoutFor, seasonFor, paletteFor } from "../src/lib/tapcap/season.ts";
import { groupPosts, GROUP_GAP_MS } from "../src/lib/feed/group.ts";

const iso = (s: string) => new Date(s).getTime();

test("dayKey respects the time zone", () => {
  const t = "2026-11-29T03:30:00Z";
  assert.equal(dayKey(t, "UTC"), "2026-11-29");
  assert.equal(dayKey(t, "America/New_York"), "2026-11-28");
  assert.equal(dayKey(t, "Asia/Tokyo"), "2026-11-29");
});

test("startOfDay: plain day and DST spring-forward / fall-back (New York)", () => {
  const tz = "America/New_York";
  // Normal day: midnight EST = 05:00Z
  assert.equal(new Date(startOfDay(iso("2026-11-28T15:00:00Z"), tz)).toISOString(), "2026-11-28T05:00:00.000Z");
  // Spring forward 2026-03-08: midnight is still EST (05:00Z), day is 23h long
  assert.equal(new Date(startOfDay(iso("2026-03-08T20:00:00Z"), tz)).toISOString(), "2026-03-08T05:00:00.000Z");
  assert.equal(new Date(startOfDay(iso("2026-03-09T20:00:00Z"), tz)).toISOString(), "2026-03-09T04:00:00.000Z");
  // Fall back 2026-11-01: midnight is EDT (04:00Z)
  assert.equal(new Date(startOfDay(iso("2026-11-01T20:00:00Z"), tz)).toISOString(), "2026-11-01T04:00:00.000Z");
  // Just before local midnight still belongs to the previous day
  assert.equal(new Date(startOfDay(iso("2026-11-29T04:59:00Z"), tz)).toISOString(), "2026-11-28T05:00:00.000Z");
});

test("startOfDay: half-hour zone and zone ahead of UTC", () => {
  assert.equal(new Date(startOfDay(iso("2026-11-28T10:00:00Z"), "Asia/Kolkata")).toISOString(), "2026-11-27T18:30:00.000Z");
  assert.equal(new Date(startOfDay(iso("2026-11-28T20:00:00Z"), "Pacific/Auckland")).toISOString(), "2026-11-28T11:00:00.000Z");
});

test("streakFromDays: current, longest, grace until end of next day", () => {
  const days = new Set(["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-28"]);
  const a = streakFromDays(days, "2026-11-28");
  assert.equal(a.current, 1); assert.equal(a.longest, 3); assert.equal(a.activeToday, true);
  // Not active today, but yesterday was: streak still alive
  const b = streakFromDays(new Set(["2026-11-27", "2026-11-26"]), "2026-11-28");
  assert.equal(b.current, 2); assert.equal(b.activeToday, false);
  // Missed a full day: streak is gone
  assert.equal(streakFromDays(new Set(["2026-11-26"]), "2026-11-28").current, 0);
  assert.equal(a.week.length, 7);
  assert.equal(a.week[6], true);
});

test("streaks cross month and year boundaries", () => {
  const s = streakFromDays(new Set(["2026-12-30", "2026-12-31", "2027-01-01"]), "2027-01-01");
  assert.equal(s.current, 3);
  const leap = streakFromDays(new Set(["2028-02-28", "2028-02-29", "2028-03-01"]), "2028-03-01");
  assert.equal(leap.current, 3);
});

test("buildStreaks uses the viewer's zone for day boundaries and falls back on bad zones", () => {
  const now = iso("2026-11-29T03:30:00Z"); // still the 28th in New York
  const rows = [
    { source: "lastfm", occurred_at: "2026-11-28T23:00:00Z" },
    { source: "lastfm", occurred_at: "2026-11-27T23:00:00Z" },
    { source: "chesscom", occurred_at: "2026-11-29T01:00:00Z" },
  ];
  const ny = buildStreaks(rows, "America/New_York", now);
  assert.equal(ny.overall.current, 2);
  assert.equal(ny.overall.activeToday, true);
  const bad = buildStreaks(rows, "Not/AZone", now);
  assert.equal(bad.overall.activeToday, true);
  assert.equal(ny.apps.find((a) => a.source === "lastfm")?.current, 2);
});

test("milestones", () => {
  assert.equal(streakMilestone(7), 7);
  assert.equal(streakMilestone(8), null);
  assert.equal(milestoneFor(7)?.label, "One week");
  assert.equal(milestoneFor(8), null);
  assert.equal(milestoneFor(null), null);
  assert.equal(nextMilestone(7)?.milestone.n, 10);
  assert.equal(nextMilestone(7)?.remaining, 3);
  assert.equal(nextMilestone(1000), null);
  assert.equal(tapcapLabel(12, "today"), "TapCap No. 12 · today");
  assert.equal(tapcapLabel(null, "today"), "TapCap · today");
});

const post = (id: string, author: string, source: string, at: string) =>
  ({ id, author: { id: author }, source, occurredAt: at, kind: "x", title: id, detail: null, payload: {} }) as never;

test("groupPosts: collapses runs of 3+ from one person and app, not fewer", () => {
  const T = (h: number) => new Date(iso("2026-11-28T12:00:00Z") - h * 3600_000).toISOString();
  const three = [post("a", "u1", "lastfm", T(0)), post("b", "u1", "lastfm", T(1)), post("c", "u1", "lastfm", T(2))];
  const g = groupPosts(three);
  assert.equal(g.length, 1); assert.equal(g[0].type, "group");
  const two = groupPosts(three.slice(0, 2));
  assert.equal(two.length, 2); assert.ok(two.every((e) => e.type === "post"));
  // A gap larger than GROUP_GAP_MS splits the run
  const split = groupPosts([post("a", "u1", "lastfm", T(0)), post("b", "u1", "lastfm", T(1)), post("c", "u1", "lastfm", T(1 + GROUP_GAP_MS / 3600_000 + 1))]);
  assert.ok(split.every((e) => e.type === "post"));
  // Different people never merge
  const mixed = groupPosts([post("a", "u1", "lastfm", T(0)), post("b", "u2", "lastfm", T(0)), post("c", "u1", "lastfm", T(1))]);
  assert.ok(mixed.every((e) => e.type === "post"));
});

test("TapCap 8 PM lock: closed before, open at and after 8 PM local time", () => {
  const tz = "America/New_York";
  assert.equal(DROP_HOUR, 20);
  // 8 PM EST on 2026-11-29 = 01:00Z on the 30th
  assert.equal(new Date(unlockAt("2026-11-29", tz)).toISOString(), "2026-11-30T01:00:00.000Z");
  assert.equal(isTapcapOpen("2026-11-29", iso("2026-11-29T18:00:00Z"), tz), false); // 1 PM
  assert.equal(isTapcapOpen("2026-11-29", iso("2026-11-30T00:59:59Z"), tz), false); // 7:59:59 PM
  assert.equal(isTapcapOpen("2026-11-29", iso("2026-11-30T01:00:00Z"), tz), true); // exactly 8 PM
  assert.equal(isTapcapOpen("2026-11-29", iso("2026-11-30T04:30:00Z"), tz), true); // 11:30 PM
});

test("TapCap lock: past days open, future days closed, zones and DST", () => {
  const tz = "Asia/Tokyo";
  assert.equal(isTapcapOpen("2026-11-28", iso("2026-11-29T01:00:00Z"), tz), true); // yesterday, 10 AM there
  assert.equal(isTapcapOpen("2026-11-30", iso("2026-11-29T23:00:00Z"), tz), false); // tomorrow
  // Same instant, different viewers: 19:00Z is 4 AM next day in Tokyo (locked), 2 PM in New York (locked), 8 PM in London? (no: 19:00 GMT)
  const t = iso("2026-11-29T20:00:00Z");
  assert.equal(isTapcapOpen("2026-11-29", t, "UTC"), true);
  assert.equal(isTapcapOpen("2026-11-29", t, "America/Los_Angeles"), false);
  // Spring-forward day in New York: 8 PM is EDT (00:00Z next day)
  assert.equal(new Date(unlockAt("2026-03-08", "America/New_York")).toISOString(), "2026-03-09T00:00:00.000Z");
});

test("formatCountdown", () => {
  assert.equal(formatCountdown(0), "under a minute");
  assert.equal(formatCountdown(61_000), "2m");
  assert.equal(formatCountdown(3 * 3600_000 + 5 * 60_000), "3h 5m");
});

test("TapCap layouts: neighbouring days differ and all layouts come round", () => {
  const seen = new Set<number>();
  let prev = -1;
  for (let i = 0; i < 64; i++) {
    const d = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    const l = layoutFor(d);
    assert.ok(l >= 0 && l < LAYOUT_COUNT);
    assert.notEqual(l, prev);
    prev = l; seen.add(l);
  }
  assert.equal(seen.size, LAYOUT_COUNT);
  assert.equal(layoutFor("2026-12-05"), layoutFor("2026-12-05"));
});

test("TapCap seasons: all of December is the winter holiday theme", () => {
  for (let d = 1; d <= 31; d++) assert.equal(seasonFor(`2026-12-${String(d).padStart(2, "0")}`).id, "holiday");
  assert.equal(seasonFor("2026-01-01").id, "newyear");
  assert.equal(seasonFor("2026-02-14").id, "valentine");
  assert.equal(seasonFor("2026-07-04").id, "summer");
  assert.equal(seasonFor("2026-10-31").id, "spooky");
  assert.equal(paletteFor("2026-12-03").length, 5);
});

test("stories are never gated by the 8 PM TapCap lock", async () => {
  const { readFileSync } = await import("node:fs");
  const row = readFileSync(new URL("../src/components/home/FriendsRow.tsx", import.meta.url), "utf8");
  assert.ok(!/tapcap\/schedule|isTapcapOpen/.test(row), "FriendsRow must open stories without checking the TapCap lock");
  const feed = readFileSync(new URL("../src/components/home/HomeFeed.tsx", import.meta.url), "utf8");
  assert.match(feed, /live: true/, "pre-8 PM stories are marked live (no TapCap label/PNG)");
});
