import type { FeedItem } from "@/lib/providers/types";
import { dayKey, isValidTz } from "./streaks";
import { isMusic, isNowPlaying } from "./music";

export type RecapRange = "week" | "month";
export const RANGE_DAYS: Record<RecapRange, number> = { week: 7, month: 30 };

export interface Ranked { name: string; sub?: string; count: number }
export interface ModeStats { mode: string; games: number; wins: number; losses: number; draws: number; bestRating: number | null }
export interface GameStats { games: number; wins: number; losses: number; draws: number; bestRating: number | null; netRating: number; modes: ModeStats[] }
const MODE_ORDER = ["bullet", "blitz", "rapid", "classical", "daily"];
export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** "Blitz 8 · Rapid 3": per time class game counts, most played first. */
export const modeBreakdown = (modes: ModeStats[]) => modes.map((m) => `${cap(m.mode)} ${m.games}`).join(" · ");
export interface Recap {
  total: number;
  activeDays: number;
  songs: number;
  topArtists: Ranked[];
  topTracks: Ranked[];
  chess: GameStats | null;
  films: { count: number; titles: string[]; avgRating: number | null };
  reddit: { posts: number; comments: number } | null;
  duolingo: { streak: number | null; sessions: number } | null;
  sources: string[];
}

function rank(map: Map<string, Ranked>, n = 3): Ranked[] {
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, n);
}
function bump(map: Map<string, Ranked>, key: string, name: string, sub?: string) {
  const cur = map.get(key);
  if (cur) cur.count++;
  else map.set(key, { name, sub, count: 1 });
}

/** Pure: stored feed items (already filtered by privacy/RLS) -> headline stats for a window. */
export function buildRecap(items: FeedItem[], tz = "UTC"): Recap {
  const artists = new Map<string, Ranked>();
  const tracks = new Map<string, Ranked>();
  const zone = isValidTz(tz) ? tz : "UTC";
  const days = new Set<string>();
  const sources = new Set<string>();
  const game: GameStats = { games: 0, wins: 0, losses: 0, draws: 0, bestRating: null, netRating: 0, modes: [] };
  const modeMap = new Map<string, ModeStats>();
  const titles: string[] = [];
  const ratings: number[] = [];
  const reddit = { posts: 0, comments: 0 };
  const duo = { streak: null as number | null, sessions: 0 };
  let songs = 0;

  for (const it of items) {
    days.add(dayKey(it.occurredAt, zone));
    sources.add(it.source);
    const p = it.payload as Record<string, unknown>;
    if (isMusic(it.source) && it.kind === "track") {
      songs++;
      const artist = String(p.artist ?? it.detail ?? "").trim();
      const track = String(p.track ?? it.title).trim();
      if (artist) bump(artists, artist.toLowerCase(), artist);
      if (track) bump(tracks, `${artist}|${track}`.toLowerCase(), track, artist);
    } else if ((it.source === "chesscom" || it.source === "lichess") && it.kind === "game") {
      game.games++;
      if (p.outcome === "win") game.wins++;
      else if (p.outcome === "loss") game.losses++;
      else game.draws++;
      if (typeof p.rating === "number") game.bestRating = Math.max(game.bestRating ?? 0, p.rating);
      if (typeof p.delta === "number") game.netRating += p.delta;
      const mode = typeof p.timeClass === "string" && p.timeClass ? p.timeClass : "other";
      const m = modeMap.get(mode) ?? { mode, games: 0, wins: 0, losses: 0, draws: 0, bestRating: null };
      m.games++;
      if (p.outcome === "win") m.wins++; else if (p.outcome === "loss") m.losses++; else m.draws++;
      if (typeof p.rating === "number") m.bestRating = Math.max(m.bestRating ?? 0, p.rating);
      modeMap.set(mode, m);
    } else if (it.source === "letterboxd") {
      titles.push(it.title);
      if (typeof p.rating === "number") ratings.push(p.rating);
    } else if (it.source === "reddit") {
      if (it.kind === "post") reddit.posts++;
      else reddit.comments++;
    } else if (it.source === "duolingo") {
      duo.sessions++;
      if (typeof p.streak === "number") duo.streak = Math.max(duo.streak ?? 0, p.streak);
    }
  }

  return {
    // Live "now playing" rows are not plays or taps, so every page counts the same number.
    total: items.filter((i) => !isNowPlaying(i.source, i.kind)).length,
    activeDays: days.size,
    songs,
    topArtists: rank(artists),
    topTracks: rank(tracks),
    chess: game.games
      ? { ...game, modes: [...modeMap.values()].sort((a, b) => b.games - a.games || MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode)) }
      : null,
    films: {
      count: titles.length,
      titles: titles.slice(0, 3),
      avgRating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
    },
    reddit: reddit.posts + reddit.comments ? reddit : null,
    duolingo: duo.sessions ? duo : null,
    sources: [...sources],
  };
}

/** "Most played: X" only when that artist really repeats (2+ plays); otherwise a neutral fallback. */
export function mostPlayedLine(r: Pick<Recap, "topArtists">, fallback: string): string;
export function mostPlayedLine(r: Pick<Recap, "topArtists">, fallback?: string): string | undefined;
export function mostPlayedLine(r: Pick<Recap, "topArtists">, fallback?: string): string | undefined {
  const t = r.topArtists[0];
  return t && t.count >= 2 ? `Most played: ${t.name}` : fallback;
}
