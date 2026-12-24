import { test } from "node:test";
import assert from "node:assert/strict";
import { dayKey, streakFromDays, buildStreaks, milestoneFor as streakMilestone } from "../src/lib/feed/streaks.ts";
import { startOfDay } from "../src/lib/feed/day.ts";
import { milestoneFor, nextMilestone, tapcapLabel } from "../src/lib/tapcap/number.ts";
import { isTapcapOpen, unlockAt, formatCountdown, DROP_HOUR } from "../src/lib/tapcap/schedule.ts";
import { LAYOUT_COUNT, layoutFor, seasonFor, paletteFor } from "../src/lib/tapcap/season.ts";
import { groupPosts, dedupeMusic, GROUP_GAP_MS } from "../src/lib/feed/group.ts";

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

import { buildSlides } from "../src/lib/feed/stories.ts";
import { mostPlayedLine } from "../src/lib/feed/recap.ts";

const scrobble = (id: string, artist: string, track: string, at: string, kind = "track") => ({
  id, source: "lastfm", kind, title: track, detail: artist, payload: { artist, track }, occurredAt: at,
});

test("story Listening card: count, list and most-played agree", () => {
  const now = iso("2026-11-29T20:00:00Z");
  const items = [
    scrobble("1", "Def Leppard", "Heaven Is", "2026-11-29T15:00:00Z"),
    scrobble("2", "Justice", "Neverender", "2026-11-29T15:05:00Z"),
    scrobble("3", "Bad Bunny", "DÁKITI", "2026-11-29T15:10:00Z"),
    scrobble("4", "Bad Bunny", "Now blip", "2026-11-29T15:11:00Z", "nowplaying"),
  ];
  const s = buildSlides(items, "UTC", 0, now).find((x) => x.id === "music")!;
  assert.equal(s.big, "3 songs");
  assert.equal(s.tracks?.length, 3);
  assert.ok(!s.sub?.startsWith("Most played"), "no repeats means no Most played");
  items.push(scrobble("5", "Justice", "Neverender", "2026-11-29T16:00:00Z"));
  const s2 = buildSlides(items, "UTC", 0, now).find((x) => x.id === "music")!;
  assert.equal(s2.big, "4 songs");
  assert.equal(s2.sub, "Most played: Justice");
});

test("mostPlayedLine needs 2+ plays", () => {
  assert.equal(mostPlayedLine({ topArtists: [{ name: "A", count: 1 }] }, "x"), "x");
  assert.equal(mostPlayedLine({ topArtists: [{ name: "A", count: 2 }] }), "Most played: A");
});

import { suggestionReason } from "../src/lib/social/suggest-label.ts";
test("suggestionReason combines mutual friends and shared apps", () => {
  assert.equal(suggestionReason(0, []), "New on Tap");
  assert.equal(suggestionReason(1, []), "1 mutual friend");
  assert.equal(suggestionReason(3, ["Last.fm"]), "3 mutual friends · Also on Last.fm");
  assert.equal(suggestionReason(0, ["Last.fm", "Chess.com"]), "Also on Last.fm and Chess.com");
  assert.equal(suggestionReason(2, ["a", "b", "c"]), "2 mutual friends · 3 apps in common");
});

test("dedupeMusic: now-playing + its scrobble, repeated syncs and double scrobbles count once", () => {
  const mk = (id: string, kind: string, title: string, at: string) =>
    ({ ...post(id, "u1", "lastfm", at), kind, title, detail: "Artist", payload: { artist: "Artist", track: title } }) as ReturnType<typeof post>;
  const out = dedupeMusic([
    mk("a", "listening", "Song", "2026-11-30T10:10:00Z"),
    mk("b", "listening", "Song", "2026-11-30T10:05:00Z"),
    mk("c", "track", "Song", "2026-11-30T10:03:00Z"),
    mk("d", "track", "Song", "2026-11-30T10:03:30Z"),
    mk("e", "track", "Song", "2026-11-30T08:00:00Z"),
  ].sort((x, y) => iso(y.occurredAt) - iso(x.occurredAt)));
  assert.deepEqual(out.map((p) => p.id).sort(), ["d", "e"]);
});

import { summarizeWorkout, describeWorkout } from "../src/lib/providers/hevy/summary.ts";

test("Hevy workout summary skips warmups and totals volume", () => {
  const w = summarizeWorkout({
    id: "w1", title: "Push day", start_time: "2026-12-01T10:00:00Z", end_time: "2026-12-01T11:05:00Z",
    exercises: [
      { title: "Bench Press", sets: [{ type: "warmup", weight_kg: 20, reps: 10 }, { type: "normal", weight_kg: 100, reps: 5 }, { type: "normal", weight_kg: 100, reps: 5 }] },
      { title: "Dips", sets: [{ type: "normal", weight_kg: null, reps: 12 }] },
    ],
  });
  assert.equal(w.sets, 3);
  assert.equal(w.volumeKg, 1000);
  assert.equal(w.minutes, 65);
  assert.deepEqual(w.top, ["Bench Press", "Dips"]);
  assert.equal(describeWorkout(w), "1h 5m · 2 exercises · 3 sets · 1,000 kg lifted");
});

// --- Social audit: time zones and music counts ---
import { dailySeries, dayStreak } from "../src/lib/feed/stats";
import { buildRecap as recapOf } from "../src/lib/feed/recap";
import { buildSlides as slidesOf } from "../src/lib/feed/stories";

const mk = (source: string, kind: string, occurredAt: string, extra: Record<string, unknown> = {}) =>
  ({ id: occurredAt + source + kind, source, kind, title: "Song", detail: "Artist", payload: { artist: "Artist", track: "Song", ...extra }, occurredAt }) as never;

test("stats streak and daily buckets use the viewer's day, not UTC", () => {
  // 03:30 UTC on the 2nd is still the evening of the 1st in New York.
  const now = Date.parse("2026-12-02T03:30:00Z");
  const items = [mk("chesscom", "game", "2026-12-02T01:00:00Z"), mk("chesscom", "game", "2026-12-01T15:00:00Z")];
  const series = dailySeries(items, now, 3, "America/New_York");
  assert.deepEqual(series.map((d) => d.day), ["2026-11-29", "2026-11-30", "2026-12-01"]);
  assert.equal(series[2].count, 2);
  assert.equal(dayStreak(["2026-12-01", "2026-11-30"], now, "America/New_York"), 2);
});

test("recap counts music from any music app and ignores now-playing rows", () => {
  const items = [mk("listenbrainz", "track", "2026-12-01T10:00:00Z"), mk("spotify", "track", "2026-12-01T11:00:00Z"), mk("listenbrainz", "listening", "2026-12-01T12:00:00Z")];
  const r = recapOf(items, "America/New_York");
  assert.equal(r.songs, 2);
  assert.equal(r.total, 2);
});

test("TapCap story has a music slide for ListenBrainz and Spotify users", () => {
  const now = Date.parse("2026-12-01T20:00:00Z");
  const slides = slidesOf([mk("listenbrainz", "track", "2026-12-01T18:00:00Z"), mk("listenbrainz", "listening", "2026-12-01T19:00:00Z")], "UTC", 0, now);
  assert.equal(slides[0].big, "1 tap");
  assert.ok(slides.some((s) => s.id === "music"));
});

// ---- Chess extras: shapes follow chess.com's published monthly archive and Lichess's games export ----
import { openingFromChesscom, openingFromName, boardOf, isUpset, toughOpponent } from "../src/lib/providers/chesscom/extras.ts";
import { eventsFromGames } from "../src/lib/providers/chesscom/events.ts";

test("chess openings: chess.com PGN tag, older eco url, Lichess name", () => {
  const pgn = '[Event "Live Chess"]\n[ECO "B90"]\n[ECOUrl "https://www.chess.com/openings/Sicilian-Defense-Open-Najdorf-Variation-6.Be3-e5"]\n\n1. e4 c5';
  assert.equal(openingFromChesscom({ pgn }), "Sicilian Defense");
  assert.equal(openingFromChesscom({ eco: "https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.d3" }), "Italian Game");
  assert.equal(openingFromChesscom({ eco: "https://www.chess.com/openings/Zukertort-Opening-1...d5" }), "Zukertort Opening");
  assert.equal(openingFromChesscom({ pgn: "1. e4 e5" }), null);
  assert.equal(openingFromChesscom({}), null);
  assert.equal(openingFromName("Sicilian Defense: Najdorf Variation"), "Sicilian Defense");
  assert.equal(openingFromName("Van't Kruijs Opening"), "Van't Kruijs Opening");
  assert.equal(openingFromName(undefined), null);
});

test("chess final position: only a valid 8x8 piece placement is kept", () => {
  assert.equal(boardOf("r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3"), "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R");
  assert.equal(boardOf("8/8/8/8/8/8/8/8"), "8/8/8/8/8/8/8/8");
  assert.equal(boardOf("<script>"), null);
  assert.equal(boardOf("8/8/8/8/8/8/8"), null);
  assert.equal(boardOf("9/8/8/8/8/8/8/8"), null);
  assert.equal(boardOf("ppppppppp/8/8/8/8/8/8/8"), null);
  assert.equal(boardOf(undefined), null);
});

test("chess upset and tough-opponent wording", () => {
  assert.equal(isUpset("win", 1200, 1300), true);
  assert.equal(isUpset("win", 1200, 1299), false);
  assert.equal(isUpset("loss", 1200, 1500), false);
  assert.equal(isUpset("win", undefined, 1500), false);
  assert.equal(toughOpponent("loss", 1200, 1350), true);
  assert.equal(toughOpponent("loss", 1200, 1250), false);
});

test("chess events carry the opening and board when present and still work without", () => {
  const base = { url: "u1", endTime: 1_800_000_000, timeClass: "rapid", timeControl: "600", rated: true, color: "white" as const, outcome: "win" as const, result: "resigned", myRating: 1210, opponent: "x", opponentRating: 1400 };
  const [a] = eventsFromGames([{ ...base, opening: "Italian Game", board: "8/8/8/8/8/8/8/8" }], 1_800_000_100);
  assert.equal(a.payload.opening, "Italian Game");
  assert.equal(a.payload.board, "8/8/8/8/8/8/8/8");
  const [b] = eventsFromGames([base], 1_800_000_100);
  assert.equal("opening" in b.payload, false);
  assert.equal("board" in b.payload, false);
});

test("startOfDay: zones whose clocks skip midnight still start the day inside that day", () => {
  for (const [tz, at] of [["America/Havana", "2026-03-08T13:17:00Z"], ["America/Santiago", "2026-09-06T13:17:00Z"], ["Atlantic/Azores", "2026-03-29T13:17:00Z"]] as const) {
    const t = iso(at);
    const s = startOfDay(t, tz);
    assert.equal(dayKey(s, tz), dayKey(t, tz), `${tz}: the start of the day is in the day`);
    assert.notEqual(dayKey(s - 1, tz), dayKey(t, tz), `${tz}: one millisecond earlier is the day before`);
  }
});

test("chess opening names read well for common chess.com slugs and Lichess variants are not drawn", () => {
  const o = (slug: string) => openingFromChesscom({ eco: `https://www.chess.com/openings/${slug}` });
  assert.equal(o("Queens-Gambit-Declined-Orthodox-Defense-5.Bg5"), "Queens Gambit");
  assert.equal(o("Kings-Pawn-Opening-Kings-Knight-Opening-2...Nc6"), "Kings Pawn Opening");
  assert.equal(o("Caro-Kann-Defense-Advance-Variation-3.e5"), "Caro Kann Defense");
  assert.equal(o("Scandinavian-Defense-2.exd5"), "Scandinavian Defense");
  assert.equal(o("Reti-Opening-1.Nf3"), "Reti Opening");
  // crazyhouse pockets and promoted-piece marks are rejected, so those cards use the plain tile
  assert.equal(boardOf("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[Pp] w KQkq - 0 1"), null);
  assert.equal(boardOf("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNQ~ w - - 0 1"), null);
  // castled, promoted and flipped-colour positions are just piece placements
  assert.equal(boardOf("2kr3r/8/8/8/8/8/8/R4RK1"), "2kr3r/8/8/8/8/8/8/R4RK1");
});

import { seenOffers, withOfferSeen } from "../src/lib/offers/cookie.ts";
import { readAllPages } from "../src/lib/feed/pages.ts";
import { LookupFailed, isMissingFeature } from "../src/lib/feed/lookup.ts";

test("offers are remembered per person, so a shared device doesn't hide them from the next person", () => {
  const ana = "aaaaaaaa-1111", ben = "bbbbbbbb-2222";
  let c = withOfferSeen(undefined, ana, "push");
  assert.deepEqual([...seenOffers(c, ana)], ["push"]);
  assert.deepEqual([...seenOffers(c, ben)], []);
  c = withOfferSeen(c, ben, "circle");
  assert.deepEqual([...seenOffers(c, ana)], ["push"]);
  assert.deepEqual([...seenOffers(c, ben)], ["circle"]);
  assert.equal(withOfferSeen(c, ana, "push"), c, "no change when already seen");
  assert.ok(seenOffers("push,circle", ben).has("push"), "old entries without an id still count");
  let big = ""; for (let i = 0; i < 60; i++) big = withOfferSeen(big, `u${String(i).padStart(7, "0")}`, "push");
  assert.ok(big.split(",").length <= 24);
});

test("a failed page read is an error, never a shorter history", async () => {
  const ok = (n: number) => ({ data: Array.from({ length: n }, (_, i) => i), error: null });
  assert.equal((await readAllPages<number>(async (f) => (f === 0 ? ok(1000) : ok(5)))).length, 1005);
  await assert.rejects(readAllPages<number>(async (f) => (f === 0 ? ok(1000) : { data: null, error: { message: "boom" } })), LookupFailed);
  await assert.rejects(readAllPages<number>(async () => ({ data: null, error: { message: "boom" } })), LookupFailed);
});

test("missing database features are told apart from real failures", () => {
  assert.equal(isMissingFeature({ code: "PGRST202", message: "Could not find the function public.unverified_sources" }), true);
  assert.equal(isMissingFeature({ code: "42703", message: "column connections.unproven does not exist" }), true);
  assert.equal(isMissingFeature({ code: "57014", message: "canceling statement due to statement timeout" }), false);
  assert.equal(isMissingFeature(null), false);
});

test("profile cover only tints with lively colours", async () => {
  const { livelyColor } = await import("../src/lib/profile/cover.ts");
  assert.equal(livelyColor("#1db954"), true);
  assert.equal(livelyColor("#a0a0a0"), false); // gray
  assert.equal(livelyColor("#111111"), false); // near black
  assert.equal(livelyColor("#ffffff"), false);
  assert.equal(livelyColor("var(--brand)"), false);
});

import { cleanSearch, rankPeople } from "../src/lib/social/search-query.ts";

test("friend search: @names, pasted links and spaces all find the person", () => {
  assert.equal(cleanSearch("  @Nova "), "Nova");
  assert.equal(cleanSearch("https://taplive.app/invite/Nova_Q?x=1"), "nova_q");
  assert.equal(cleanSearch("taplive.app/u/bob"), "bob");
  assert.equal(cleanSearch("Bob Stone"), "Bob Stone");
  assert.equal(cleanSearch("x".repeat(60)).length, 30);
});

test("friend search: exact username first, then prefix, then the rest in order", () => {
  const p = (handle: string, displayName: string) => ({ handle, displayName });
  const out = rankPeople([p("zed", "Bob Stone"), p("bobby", "Robert"), p("bob", "Someone")], "bob").map((x) => x.handle);
  assert.deepEqual(out, ["bob", "bobby", "zed"]);
});

import { classifyMissing, hasCodeBase } from "../src/lib/verification/proof-text.ts";

test("a missing code is told apart: cut off, an older code, or nothing", () => {
  const code = "TAP-ABCD-2345";
  assert.equal(hasCodeBase("Honolulu tap-abcd-\n2345", code), true); // case and line breaks don't matter
  assert.equal(classifyMissing("Honolulu TAP-ABCD", code), "partial");
  assert.equal(classifyMissing("Honolulu TAP-ABCD-23", code), "partial");
  assert.equal(classifyMissing("Honolulu TAP-ZZZZ-9999", code), "older");
  assert.equal(classifyMissing("Honolulu", code), "none");
  assert.equal(classifyMissing("a TAP- b", code), "none");
});
