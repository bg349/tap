import test from "node:test";
import assert from "node:assert/strict";
import { dayNote, type DayTotals } from "../src/lib/tapcap/context.ts";
import { buildSlides } from "../src/lib/feed/stories.ts";
import { cardDataFromStory } from "../src/lib/tapcap/card.ts";
import type { FeedItem } from "../src/lib/providers/types.ts";

const t = (taps: number, label = "Chess"): DayTotals => ({ taps, groups: [{ label, n: taps }] });
const mk = (id: string, source: string, kind: string, title: string, detail: string | null, payload: Record<string, unknown>, at: string): FeedItem =>
  ({ id, source, kind, title, detail, payload, occurredAt: at }) as FeedItem;

test("dayNote: needs real history before it claims a record, and never uses loss wording", () => {
  const few = new Map([["2026-12-20", t(2)], ["2026-12-21", t(9)]]);
  assert.doesNotMatch(dayNote(few, "2026-12-21")?.text ?? "", /busiest|biggest/, "two days of history must not claim a record");
  const many = new Map<string, DayTotals>();
  for (const [i, n] of [3, 4, 2, 5, 3, 4, 2, 3].entries()) many.set(`2026-12-${10 + i}`, t(n));
  many.set("2026-12-18", t(11));
  assert.match(dayNote(many, "2026-12-18")!.text, /biggest Chess day|busiest day/i);
  for (const d of many.keys()) assert.doesNotMatch(dayNote(many, d)?.text ?? "", /miss|lost|break|behind|streak/i);
  assert.equal(dayNote(new Map(), "2026-12-18"), null);
});

test("dayNote: 'Up from' only for real increases, 'Every day this week' only with seven active days", () => {
  const m = new Map<string, DayTotals>([["2026-12-17", t(4)], ["2026-12-18", t(7)]]);
  assert.equal(dayNote(m, "2026-12-18")!.text, "Up from 4 yesterday");
  const week = new Map<string, DayTotals>();
  for (let i = 12; i <= 18; i++) week.set(`2026-12-${i}`, t(2));
  assert.equal(dayNote(week, "2026-12-18")!.text, "Every day this week");
});

test("steam and xbox count once per game, and Wordle/workouts get their own facts", () => {
  const items = [
    mk("1", "steam", "played", "Hades", "2h in the last 2 weeks · 88h total", {}, "2026-12-18T10:00:00Z"),
    mk("2", "steam", "played", "Hades", "3h in the last 2 weeks · 89h total", {}, "2026-12-18T12:00:00Z"),
    mk("3", "wordle", "result", "Wordle 1290 3/6", "Impressive", { guesses: 3, streak: 5 }, "2026-12-18T07:00:00Z"),
    mk("4", "hevy", "workout", "Push day", "58 min", { top: ["Bench Press"] }, "2026-12-18T17:00:00Z"),
  ];
  const slides = buildSlides(items, "UTC", 0, Date.parse("2026-12-18T21:00:00Z"));
  assert.equal(slides[0].big, "3 taps", "Hades counts once");
  const data = cardDataFromStory({ slides, userId: "u", handle: "m", name: "M", sig: "s" }, { name: "M", handle: "m" }, "2026-12-18");
  assert.ok(data.highlights.some((h) => h.label === "Wordle"));
  assert.ok(data.highlights.some((h) => h.text.includes("5 days solved")));
  assert.ok(data.highlights.some((h) => h.text.includes("Bench Press")));
  assert.equal(data.headlines?.[0], "Wordle in 3");
});

test("chess facts: no opponent names, no negative rating row", () => {
  const g = (i: number, outcome: string, delta: number) => mk(`c${i}`, "chesscom", "game", `x ${i}`, null,
    { outcome, opponent: "SecretName", opponentRating: 1700 + i, rating: 1500, delta, timeClass: "blitz" }, `2026-12-18T1${i}:00:00Z`);
  const slides = buildSlides([g(1, "win", -5), g(2, "loss", -6)], "UTC", 0, Date.parse("2026-12-18T21:00:00Z"));
  const text = JSON.stringify(slides.map((s) => s.extra));
  assert.doesNotMatch(text, /SecretName/);
  assert.doesNotMatch(text, /Rating/);
  assert.match(text, /against a 1701/);
});

import { shapeOfDay, usualFor, upBy } from "../src/lib/tapcap/shape.ts";
{
  const it = (source: string, at: string, kind = "track", title = "x") => ({ id: at + source, source, kind, title, detail: null, payload: {}, occurredAt: at }) as never;
  test("shapeOfDay: hours in the viewer's zone, first/last, one clear peak", () => {
    const s = shapeOfDay([it("lichess", "2026-12-01T20:05:00Z", "game"), it("lichess", "2026-12-01T20:40:00Z", "game"), it("lichess", "2026-12-01T20:50:00Z", "game"), it("lastfm", "2026-12-01T23:30:00Z")], "America/New_York");
    assert.equal(s.hours[15], 3); assert.equal(s.peak, 15); assert.equal(s.first, "3:05 PM"); assert.equal(s.last, "6:30 PM");
    assert.equal(s.total, 4); assert.equal(s.lead[15], "chess");
  });
  test("usualFor needs 3 earlier same-weekday days; upBy only reports clear good news", () => {
    const m = new Map<string, ReturnType<typeof shapeOfDay>>();
    for (const d of ["2026-12-01", "2026-11-24"]) m.set(d, shapeOfDay([it("lastfm", `${d}T12:00:00Z`)], "UTC"));
    assert.equal(usualFor("2026-12-08", m), null);
    m.set("2026-11-17", shapeOfDay([it("lastfm", "2026-11-17T12:00:00Z")], "UTC"));
    assert.equal(usualFor("2026-12-08", m)?.total, 1);
    assert.equal(upBy(10, 5), 100); assert.equal(upBy(4, 5), null); assert.equal(upBy(5, 2), null);
  });
}
