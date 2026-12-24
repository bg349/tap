import { playMinutes } from "./duration";
import type { FeedItem } from "@/lib/providers/types";
import { buildRecap, cap, mostPlayedLine } from "./recap";
import { dayKey, isValidTz } from "./streaks";
import { isMusic, isNowPlaying } from "./music";
import { chessExtras, chessHeadline, musicExtras, musicHeadline, otherAppSlides } from "@/lib/tapcap/facts";

export interface Slide {
  id: string;
  emoji: string;
  label: string;
  big: string;
  sub?: string;
  lines?: string[];
  /** Optional numbers the viewer draws as visuals (board, stars, flame). */
  wld?: [number, number, number];
  net?: number;
  stars?: number;
  days?: number;
  /** Extra true facts for the TapCap picture (one row each), used when the day has room. Never shown as story text. */
  extra?: { label: string; text: string }[];
  /** A short true headline for the picture's title, e.g. "5 wins on the board". Optional. */
  headline?: string;
  /** A real item behind this slide, so viewers can react or reply to it. */
  itemId?: string;
  /** Songs on this slide, playable as 30s previews. */
  /** How the day's taps split by app, biggest first (intro slide). */
  breakdown?: { key: string; emoji: string; label: string; n: number; unit?: string }[];
  /** The most played song of the day, used as quiet background music. */
  anthem?: { title: string; artist: string; art?: string | null };
  tracks?: { title: string; artist: string; art?: string | null; link?: string | null }[];
}
export interface Story {
  userId: string;
  handle: string;
  name: string;
  avatarUrl?: string | null;
  /** Changes whenever new activity lands, so "seen" can be tracked locally. */
  sig: string;
  /** Header text for archived days, e.g. "TapCap · Nov 12". Defaults to "TapCap · today". */
  label?: string;
  /** This person's own TapCap number (their Nth active day) and the milestone it hits, if any. */
  tapcapNo?: number;
  /** Before the 8 PM TapCap drop: live activity only, no TapCap label, milestone or PNG card. */
  live?: boolean;
  /** A true line placing the day among the person's recent days ("Your busiest day in 2 weeks"). */
  note?: { text: string; headline?: string } | null;
  milestone?: { n: number; emoji: string; label: string; blurb: string } | null;
  /** The local day this story covers (YYYY-MM-DD); seeds the daily TapCap card look. */
  day?: string;
  slides: Slide[];
}

export const GROUPS: Record<string, { key: string; emoji: string; label: string }> = {
  lastfm: { key: "music", emoji: "🎧", label: "Music" },
  spotify: { key: "music", emoji: "🎧", label: "Music" },
  listenbrainz: { key: "music", emoji: "🎧", label: "Music" },
  chesscom: { key: "chess", emoji: "♟️", label: "Chess" },
  lichess: { key: "chess", emoji: "♟️", label: "Chess" },
  letterboxd: { key: "film", emoji: "🎬", label: "Films" },
  reddit: { key: "reddit", emoji: "💬", label: "Reddit" },
  duolingo: { key: "duo", emoji: "🌍", label: "Duolingo" },
  github: { key: "github", emoji: "👩‍💻", label: "GitHub" },
  roblox: { key: "roblox", emoji: "🧱", label: "Roblox" },
  steam: { key: "steam", emoji: "🎮", label: "Steam" },
  xbox: { key: "xbox", emoji: "🎮", label: "Xbox" },
  twitch: { key: "twitch", emoji: "📺", label: "Twitch" },
  anilist: { key: "anilist", emoji: "📚", label: "AniList" },
  bluesky: { key: "bluesky", emoji: "🦋", label: "Bluesky" },
  mastodon: { key: "mastodon", emoji: "🐘", label: "Mastodon" },
  youtube: { key: "youtube", emoji: "▶️", label: "YouTube" },
  hackernews: { key: "hackernews", emoji: "🟧", label: "Hacker News" },
  codeforces: { key: "codeforces", emoji: "🏆", label: "Codeforces" },
  hevy: { key: "hevy", emoji: "🏋️", label: "Workouts" },
  wordle: { key: "wordle", emoji: "🟩", label: "Wordle" },
};
/** Apps whose rows are game sessions: one tap per game, however many times its playtime changed. */
export const GAME_SOURCES = ["roblox", "steam", "xbox"];
export function breakdownOf(items: FeedItem[]): NonNullable<Slide["breakdown"]> {
  const m = new Map<string, { key: string; emoji: string; label: string; n: number; unit?: string }>();
  const games = new Set<string>();
  for (const i of items) {
    if (GAME_SOURCES.includes(i.source)) {
      // Games count once per unique game played, not per session, badge or playtime update.
      if (i.kind !== "played" && i.kind !== "playing") continue;
      const t = `${i.source}:${i.title.toLowerCase()}`;
      if (games.has(t)) continue;
      games.add(t);
    }
    const g = GROUPS[i.source] ?? { key: i.source, emoji: "✨", label: i.source.charAt(0).toUpperCase() + i.source.slice(1) };
    const cur = m.get(g.key);
    if (cur) cur.n++; else m.set(g.key, { ...g, n: 1, unit: GAME_SOURCES.includes(i.source) ? "games" : undefined });
  }
  return [...m.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

const plural = (n: number, w: string, many = `${w}s`) => `${n} ${n === 1 ? w : many}`;

/** Pure: a person's feed items (already RLS-filtered) -> today's story slides. Empty when nothing today. */
export function buildSlides(items: FeedItem[], tz: string, streak: number, now = Date.now()): Slide[] {
  const zone = isValidTz(tz) ? tz : "UTC";
  const today = dayKey(now, zone);
  const todays = items.filter((i) => dayKey(i.occurredAt, zone) === today);
  if (!todays.length) return [];
  const r = buildRecap(todays);
  // Live "now playing" rows aren't plays; count only real scrobbles so the totals match the Music page.
  const counted = todays.filter((i) => !isNowPlaying(i.source, i.kind));
  const idOf = (pred: (i: FeedItem) => boolean) =>
    todays.filter(pred).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))[0]?.id;
  const count = (pred: (i: FeedItem) => boolean) => todays.filter(pred).length;
  const breakdown = breakdownOf(counted);
  // The headline number is exactly what the per-app rows add up to (games count once each, now-playing rows not at all).
  const tapTotal = breakdown.reduce((n, b) => n + b.n, 0);
  const slides: Slide[] = [
    { id: "intro", emoji: "✨", label: "Today", big: plural(tapTotal, "tap"), sub: `across ${plural(breakdown.length, "app")}`, breakdown },
  ];
  if (r.songs) {
    const seen = new Set<string>();
    const tracks = todays
      .filter((i) => isMusic(i.source) && i.kind === "track")
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .flatMap((i) => {
        const p = i.payload as Record<string, string | null>;
        const key = `${i.detail}|${i.title}`.toLowerCase();
        if (!i.title || seen.has(key)) return [];
        seen.add(key);
        return [{ title: i.title, artist: i.detail ?? "", art: p.imageUrl, link: p.url }];
      })
      .slice(0, 3);
    // Anthem = the most-played track today; ties go to the most recently played (never alphabetical).
    const plays = new Map<string, { title: string; artist: string; n: number; last: string; art: string | null }>();
    for (const i of todays) {
      if (!isMusic(i.source) || i.kind !== "track") continue;
      const p = i.payload as Record<string, string | null>;
      const artist = String(p.artist ?? i.detail ?? "").trim();
      const title = String(p.track ?? i.title ?? "").trim();
      if (!artist || !title) continue;
      const k = `${artist}|${title}`.toLowerCase();
      const cur = plays.get(k);
      if (cur) { cur.n++; if (i.occurredAt > cur.last) cur.last = i.occurredAt; cur.art ??= p.imageUrl ?? null; }
      else plays.set(k, { title, artist, n: 1, last: i.occurredAt, art: p.imageUrl ?? null });
    }
    const top = [...plays.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last))[0];
    slides.push({
      anthem: top ? { title: top.title, artist: top.artist, art: top.art } : undefined,
      tracks, itemId: idOf((i) => isMusic(i.source)),
      id: "music", emoji: "🎧", label: "Listening", big: plural(r.songs, "song"),
      sub: mostPlayedLine(r, tracks[0] ? `Latest: ${tracks[0].title}` : undefined),
      lines: r.topTracks.slice(0, 3).map((t) => (t.sub ? `${t.name} · ${t.sub}` : t.name)),
      extra: musicExtras(r, top),
      headline: musicHeadline(r, top),
    });
  }
  if (r.chess) {
    const c = r.chess;
    slides.push({
      id: "chess", emoji: "♟️", label: "Chess", big: plural(c.games, "game"),
      sub: [c.wins ? plural(c.wins, "win") : "", c.losses ? plural(c.losses, "loss", "losses") : "", c.draws ? plural(c.draws, "draw") : ""].filter(Boolean).join(" · "),
      itemId: idOf((i) => i.source === "chesscom" || i.source === "lichess"),
      extra: chessExtras(todays.filter((i) => (i.source === "chesscom" || i.source === "lichess") && i.kind === "game"), c),
      headline: chessHeadline(c),
      wld: [c.wins, c.losses, c.draws], net: c.netRating,
      lines: [
        ...c.modes.slice(0, 3).map((m) => `${cap(m.mode)} · ${m.wins}W ${m.losses}L${m.draws ? ` ${m.draws}D` : ""}${m.bestRating ? ` · peak ${m.bestRating}` : ""}`),
        c.netRating ? `${c.netRating > 0 ? "+" : ""}${c.netRating} rating today` : "",
      ].filter(Boolean),
    });
  }
  if (r.films.count) {
    slides.push({
      id: "film", emoji: "🎬", label: "Films", big: plural(r.films.count, "film"),
      sub: r.films.avgRating ? `Average ${r.films.avgRating}★` : undefined, lines: r.films.titles, itemId: idOf((i) => i.source === "letterboxd"), stars: r.films.avgRating ?? undefined,
    });
  }
  if (r.reddit) {
    slides.push({ id: "reddit", emoji: "💬", label: "Reddit", big: plural(r.reddit.posts + r.reddit.comments, "contribution"), sub: `${plural(r.reddit.posts, "post")} · ${plural(r.reddit.comments, "comment")}`, itemId: idOf((i) => i.source === "reddit") });
  }
  if (r.duolingo) {
    slides.push({ id: "duo", emoji: "🌍", label: "Duolingo", big: plural(r.duolingo.sessions, "lesson"), sub: r.duolingo.streak ? `${r.duolingo.streak}-day streak` : undefined, itemId: idOf((i) => i.source === "duolingo") });
  }
  const gh = todays.filter((i) => i.source === "github");
  if (gh.length) {
    const pushes = gh.filter((i) => i.kind === "push").reduce((n, i) => n + (Number((i.payload as { count?: unknown }).count) || 1), 0);
    const prs = count((i) => i.source === "github" && i.kind === "pr");
    const repos = new Set(gh.map((i) => /\b(?:in|to|of)\s+(\S+\/\S+)|^(?:Starred|Forked|Created)\s+(\S+)/.exec(i.title)?.slice(1).find(Boolean)).filter(Boolean));
    slides.push({
      id: "github", emoji: "👩‍💻", label: "GitHub",
      big: pushes ? plural(pushes, "commit") : plural(gh.length, "contribution"),
      sub: [prs ? plural(prs, "pull request") : "", repos.size ? `in ${plural(repos.size, "repo")}` : ""].filter(Boolean).join(" · ") || undefined,
      lines: gh.slice(0, 3).map((i) => i.detail || i.title), itemId: idOf((i) => i.source === "github"),
    });
  }
  const rb = todays.filter((i) => i.source === "roblox");
  const rbPlay = rb.filter((i) => i.kind === "played" || i.kind === "playing");
  if (rbPlay.length) {
    const mins = rbPlay.reduce((a, i) => a + playMinutes(i.payload, i.occurredAt), 0);
    const games = [...new Set(rbPlay.map((i) => i.title))];
    slides.push({
      id: "roblox", emoji: "🧱", label: "Roblox", big: games.length === 1 ? games[0] : plural(games.length, "game"),
      sub: mins ? `about ${mins} min played today` : "played today", lines: games.slice(0, 3), itemId: idOf((i) => i.source === "roblox" && (i.kind === "played" || i.kind === "playing")),
    });
  } else if (rb.length) {
    slides.push({
      id: "roblox", emoji: "🏅", label: "Roblox", big: plural(rb.length, "badge"), sub: "earned today",
      lines: rb.slice(0, 3).map((i) => i.title.replace(/^Earned [“"]?|[”"]$/g, "")), itemId: idOf((i) => i.source === "roblox"),
    });
  }
  slides.push(...otherAppSlides(todays, idOf));
  if (streak >= 2) {
    const milestone = [7, 14, 30, 50, 100, 200, 365].includes(streak);
    slides.push({ id: "streak", emoji: milestone ? "🏆" : "🔥", label: milestone ? "Milestone" : "Streak", big: `${streak} days`, sub: milestone ? `${streak} days in a row, what a run` : "active on Tap in a row", days: streak });
  }
  return slides;
}

export function storySig(items: FeedItem[]): string {
  let latest = 0;
  for (const i of items) latest = Math.max(latest, new Date(i.occurredAt).getTime());
  return `${items.length}:${latest}`;
}
