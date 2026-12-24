/**
 * Friend comparisons. Pure functions over item rows the viewer is already allowed to read
 * (the database's row-level security hides anything a friend hasn't shared with them), so
 * nothing here can reveal more than the feed already does.
 */
import { isMusic } from "@/lib/feed/music";

export interface CompareRow {
  source: string;
  kind: string;
  title: string;
  detail: string | null;
  occurred_at: string;
  /** chess.com / lichess only: rating and time class pulled from the payload. */
  rating?: number | null;
  tc?: string | null;
}

export const COMPARE_DAYS = 14;
export const COMPARE_SOURCES = ["lastfm", "spotify", "listenbrainz", "letterboxd", "roblox", "steam", "chesscom", "lichess"] as const;
export const COMPARE_KINDS = ["track", "played", "playing", "watched", "review", "game"] as const;
/** Select list for the compare query (payload fields are extracted so we never pull whole payloads). */
export const COMPARE_SELECT = "source,kind,title,detail,occurred_at,rating:payload->rating,tc:payload->>timeClass";

const DAY = 86_400_000;
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const filmTitle = (t: string) => t.replace(/^(re)?watched\s+/i, "");

export interface SharedThing { name: string; today: boolean }
export interface ChessHead { source: string; mode: string; mine: number; theirs: number }
export interface Comparison {
  games: SharedThing[];
  artists: SharedThing[];
  tracks: SharedThing[];
  films: SharedThing[];
  chess: ChessHead[];
  /** 0-100 music taste match, or null when either side has too little listening to judge. */
  taste: number | null;
}

interface Seen { name: string; latest: number }

function collect(rows: CompareRow[], pick: (r: CompareRow) => string | null): Map<string, Seen> {
  const m = new Map<string, Seen>();
  for (const r of rows) {
    const name = pick(r);
    if (!name) continue;
    const key = norm(name);
    const t = Date.parse(r.occurred_at);
    const cur = m.get(key);
    if (!cur) m.set(key, { name, latest: t });
    else if (t > cur.latest) cur.latest = t;
  }
  return m;
}

function overlap(a: Map<string, Seen>, b: Map<string, Seen>, now: number): SharedThing[] {
  const out: (SharedThing & { t: number })[] = [];
  for (const [k, x] of a) {
    const y = b.get(k);
    if (!y) continue;
    out.push({ name: x.name, today: now - x.latest < DAY && now - y.latest < DAY, t: Math.min(x.latest, y.latest) });
  }
  return out.sort((p, q) => q.t - p.t).map(({ name, today }) => ({ name, today }));
}

function artistCounts(rows: CompareRow[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) {
    if (!isMusic(r.source) || r.kind !== "track" || !r.detail) continue;
    const k = norm(r.detail);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

/** Cosine similarity of square-rooted play counts, so one marathon artist doesn't swamp the rest. */
export function tasteMatch(mine: Map<string, number>, theirs: Map<string, number>): number | null {
  const plays = (m: Map<string, number>) => [...m.values()].reduce((s, n) => s + n, 0);
  if (mine.size < 3 || theirs.size < 3 || plays(mine) < 10 || plays(theirs) < 10) return null;
  let dot = 0, na = 0, nb = 0;
  for (const [k, v] of mine) {
    const a = Math.sqrt(v);
    na += a * a;
    const w = theirs.get(k);
    if (w) dot += a * Math.sqrt(w);
  }
  for (const v of theirs.values()) nb += v;
  if (!dot) return 0;
  return Math.round((dot / Math.sqrt(na * nb)) * 100);
}

const latestRating = (rows: CompareRow[]) => {
  const m = new Map<string, number>(); // rows are newest-first, so first seen wins
  for (const r of rows) {
    if ((r.source !== "chesscom" && r.source !== "lichess") || r.kind !== "game" || typeof r.rating !== "number" || !r.tc) continue;
    const k = `${r.source}:${r.tc}`;
    if (!m.has(k)) m.set(k, r.rating);
  }
  return m;
};

const MODE: Record<string, string> = { bullet: "Bullet", blitz: "Blitz", rapid: "Rapid", classical: "Classical", daily: "Daily", ultrabullet: "Ultrabullet" };

export function compare(mine: CompareRow[], theirs: CompareRow[], now = Date.now()): Comparison {
  const cutoff = now - COMPARE_DAYS * DAY;
  const recent = (rows: CompareRow[]) => rows.filter((r) => Date.parse(r.occurred_at) >= cutoff).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const a = recent(mine), b = recent(theirs);

  const game = (r: CompareRow) => ((r.source === "roblox" || r.source === "steam") && (r.kind === "played" || r.kind === "playing") ? r.title : null);
  const track = (r: CompareRow) => (isMusic(r.source) && r.kind === "track" && r.detail ? `${r.title} by ${r.detail}` : null);
  const artist = (r: CompareRow) => (isMusic(r.source) && r.kind === "track" ? r.detail : null);
  const film = (r: CompareRow) => (r.source === "letterboxd" && (r.kind === "watched" || r.kind === "review") ? filmTitle(r.title) : null);

  const ra = latestRating(a), rb = latestRating(b);
  const chess: ChessHead[] = [];
  for (const [k, mineR] of ra) {
    const theirR = rb.get(k);
    if (theirR === undefined) continue;
    const [source, tc] = k.split(":");
    chess.push({ source, mode: MODE[tc] ?? tc, mine: mineR, theirs: theirR });
  }

  return {
    games: overlap(collect(a, game), collect(b, game), now),
    artists: overlap(collect(a, artist), collect(b, artist), now),
    tracks: overlap(collect(a, track), collect(b, track), now),
    films: overlap(collect(a, film), collect(b, film), now),
    chess,
    taste: tasteMatch(artistCounts(a), artistCounts(b)),
  };
}

export const hasAnything = (c: Comparison) =>
  c.taste !== null || c.games.length + c.artists.length + c.tracks.length + c.films.length + c.chess.length > 0;

/** Short "in common" line for a friend's feed card, from what the viewer did recently. */
export interface MySets { games: Set<string>; artists: Set<string>; films: Set<string>; tracks: Set<string> }

export function mySets(rows: CompareRow[]): MySets {
  const s: MySets = { games: new Set(), artists: new Set(), films: new Set(), tracks: new Set() };
  for (const r of rows) {
    if ((r.source === "roblox" || r.source === "steam") && (r.kind === "played" || r.kind === "playing")) s.games.add(norm(r.title));
    else if (isMusic(r.source) && (r.kind === "track" || r.kind === "listening") && r.detail) {
      s.artists.add(norm(r.detail));
      s.tracks.add(norm(`${r.title}|${r.detail}`));
    } else if (r.source === "letterboxd") s.films.add(norm(filmTitle(r.title)));
  }
  return s;
}

export function commonLine(p: { source: string; kind: string; title: string; detail: string | null }, mine: MySets): string | null {
  if ((p.source === "roblox" || p.source === "steam") && mine.games.has(norm(p.title))) return `You play ${p.title} too`;
  if (isMusic(p.source) && p.detail) {
    if (mine.tracks.has(norm(`${p.title}|${p.detail}`))) return "You've played this too";
    if (mine.artists.has(norm(p.detail))) return `You listen to ${p.detail} too`;
  }
  if (p.source === "letterboxd" && mine.films.has(norm(filmTitle(p.title)))) return "You watched this too";
  return null;
}
