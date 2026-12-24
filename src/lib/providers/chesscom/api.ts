import { cacheLife } from "next/cache";
import { politeGet } from "../polite";
import type { ProviderResult } from "../types";
import { boardOf, openingFromChesscom } from "./extras";

/**
 * chess.com Published-Data API (public, no auth).
 * Docs: https://www.chess.com/news/view/published-data-api
 * CHESSCOM_API_BASE can point at a mock server for local testing.
 */
const API_BASE = process.env.CHESSCOM_API_BASE ?? "https://api.chess.com/pub";

// ---------- Raw API shapes (only the fields we use) ----------

interface RawPlayer {
  username: string;
  name?: string;
  avatar?: string;
  url: string;
  country?: string; // e.g. "https://api.chess.com/pub/country/US"
  joined?: number;
  last_online?: number;
  followers?: number;
  title?: string;
  status?: string;
  league?: string;
}

interface RawRecord {
  win: number;
  loss: number;
  draw: number;
}

interface RawModeStats {
  last?: { rating: number; date: number };
  best?: { rating: number; date: number; game?: string };
  record?: RawRecord;
}

interface RawStats {
  chess_rapid?: RawModeStats;
  chess_blitz?: RawModeStats;
  chess_bullet?: RawModeStats;
  chess_daily?: RawModeStats;
  tactics?: {
    highest?: { rating: number; date: number };
    lowest?: { rating: number; date: number };
  };
  puzzle_rush?: { best?: { score: number; total_attempts: number } };
}

interface RawGameSide {
  username: string;
  rating: number;
  result: string;
}

export interface RawGame {
  url: string;
  end_time: number;
  time_class: string;
  time_control: string;
  rated: boolean;
  rules: string;
  white: RawGameSide;
  black: RawGameSide;
  /** Present in the same monthly archive: the PGN (with the opening) and the final position. */
  pgn?: string;
  fen?: string;
  eco?: string;
}

// ---------- Normalized shapes ----------

export type ChessMode = "rapid" | "blitz" | "bullet" | "daily";
export const CHESS_MODES: ChessMode[] = ["rapid", "blitz", "bullet", "daily"];

export interface ChessModeStats {
  mode: ChessMode;
  rating: number;
  best?: number;
  record: RawRecord;
}

export interface ChessGame {
  url: string;
  endTime: number;
  timeClass: string;
  timeControl: string;
  rated: boolean;
  color: "white" | "black";
  outcome: "win" | "loss" | "draw";
  /** Raw chess.com result code, e.g. "checkmated", "resigned", "timeout". */
  result: string;
  myRating: number;
  opponent: string;
  opponentRating: number;
  /** Short opening name, e.g. "Sicilian Defense", when the game carries one. */
  opening?: string;
  /** Piece placement of the final position (first FEN field), when valid. */
  board?: string;
}

export interface ChessData {
  title?: string;
  followers?: number;
  lastOnline?: number;
  modes: ChessModeStats[];
  totals: RawRecord;
  puzzles?: { highest: number; lowest?: number };
  puzzleRushBest?: number;
  recentGames: ChessGame[];
}

// ---------- Fetching ----------

export class NotFoundError extends Error {}

export async function getJson<T>(path: string, ttlMs = 0): Promise<T> {
  // One request at a time, repeats answered from memory or by a 304, and a pause after a 429 (see ../polite.ts).
  const r = await politeGet("chess.com", `${API_BASE}${path}`, { accept: "application/json", ttlMs, gapMs: 300, cooldownMs: 120_000 });
  if (r.status === 404 || r.status === 410) throw new NotFoundError(path);
  if (r.status < 200 || r.status >= 300) throw new Error(`chess.com ${r.status} for ${path}`);
  return JSON.parse(r.body) as T;
}

/** The "Location" text of a public profile, for proof checks. null = no such player. Never answers from an old copy, and throws RateLimitedError while chess.com is asking for quiet. */
export async function fetchChessLocation(username: string): Promise<string | null> {
  const r = await politeGet("chess.com", `${API_BASE}/player/${encodeURIComponent(username)}`, { accept: "application/json", ttlMs: 0, gapMs: 300, cooldownMs: 120_000, noStale: true });
  if (r.status === 404 || r.status === 410) return null;
  if (r.status < 200 || r.status >= 300) throw new Error(`chess.com ${r.status}`);
  return String((JSON.parse(r.body) as { location?: string }).location ?? "");
}

/** When each player's newest game ended (unix seconds), so quiet players are checked less often. */
const newestGame = new Map<string, number>();
export function noteNewestGame(username: string, endTimes: number[]) {
  const t = Math.max(0, ...endTimes);
  if (t) newestGame.set(username.toLowerCase(), t);
  if (newestGame.size > 500) newestGame.delete(newestGame.keys().next().value as string);
}
/** How long this month's games may be reused: a minute or so for someone playing today, much longer for someone who has gone quiet. */
export function currentMonthTtl(username: string, nowSec = Date.now() / 1000): number {
  const t = newestGame.get(username.toLowerCase());
  if (!t) return 0;
  const idle = nowSec - t;
  return idle < 6 * 3600 ? 45_000 : idle < 3 * 86400 ? 180_000 : 600_000;
}

/** Games for one calendar month (UTC), or [] when chess.com has none. Past months never change, so they are kept for hours. */
export async function fetchMonth(username: string, back: number, now = new Date()): Promise<RawGame[]> {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
  const path = `/player/${encodeURIComponent(username)}/games/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  try {
    const m = await getJson<{ games?: RawGame[] }>(path, back === 0 ? currentMonthTtl(username) : 6 * 3600_000);
    return m.games ?? [];
  } catch (e) {
    if (e instanceof NotFoundError) return [];
    throw e;
  }
}

const DRAW_RESULTS = new Set([
  "agreed",
  "repetition",
  "stalemate",
  "insufficient",
  "50move",
  "timevsinsufficient",
]);

function outcomeOf(result: string): ChessGame["outcome"] {
  if (result === "win") return "win";
  if (DRAW_RESULTS.has(result)) return "draw";
  return "loss";
}

export function toGame(raw: RawGame, username: string): ChessGame {
  const isWhite = raw.white.username.toLowerCase() === username;
  const me = isWhite ? raw.white : raw.black;
  const them = isWhite ? raw.black : raw.white;
  return {
    url: raw.url,
    endTime: raw.end_time,
    timeClass: raw.time_class,
    timeControl: raw.time_control,
    rated: raw.rated,
    color: isWhite ? "white" : "black",
    outcome: outcomeOf(me.result),
    result: me.result === "win" ? them.result : me.result,
    myRating: me.rating,
    opponent: them.username,
    opponentRating: them.rating,
    opening: openingFromChesscom(raw) ?? undefined,
    board: boardOf(raw.fen) ?? undefined,
  };
}

async function fetchRecentGames(username: string, limit: number): Promise<ChessGame[]> {
  const games: RawGame[] = [];
  // Walk back month by month (newest first) until we have enough games.
  for (let back = 0; back < 3; back++) {
    games.push(...(await fetchMonth(username, back)).filter((g) => g.rules === "chess"));
    if (games.length >= limit) break;
  }
  noteNewestGame(username, games.map((g) => g.end_time));
  return games
    .sort((a, b) => b.end_time - a.end_time)
    .slice(0, limit)
    .map((g) => toGame(g, username));
}

function countryCodeOf(countryUrl?: string): string | undefined {
  const code = countryUrl?.split("/").pop();
  // chess.com uses "X*" codes for non-country regions (e.g. XE = England).
  return code && /^[A-Z]{2}$/.test(code) && !code.startsWith("X") ? code : undefined;
}

export async function fetchChessAccount(username: string): Promise<ProviderResult<ChessData>> {
  "use cache";
  try {
    const [player, stats] = await Promise.all([
      getJson<RawPlayer>(`/player/${username}`, 60_000),
      getJson<RawStats>(`/player/${username}/stats`, 60_000),
    ]);
    // Recent games are a nice-to-have; don't fail the whole card on them.
    const recentGames = await fetchRecentGames(username, 10).catch(() => []);

    const modes: ChessModeStats[] = [];
    for (const mode of CHESS_MODES) {
      const s = stats[`chess_${mode}`];
      if (!s?.last) continue;
      modes.push({
        mode,
        rating: s.last.rating,
        best: s.best?.rating,
        record: s.record ?? { win: 0, loss: 0, draw: 0 },
      });
    }
    const totals = modes.reduce(
      (t, m) => ({
        win: t.win + m.record.win,
        loss: t.loss + m.record.loss,
        draw: t.draw + m.record.draw,
      }),
      { win: 0, loss: 0, draw: 0 },
    );

    const data: ChessData = {
      title: player.title,
      followers: player.followers,
      lastOnline: player.last_online,
      modes,
      totals,
      puzzles: stats.tactics?.highest
        ? { highest: stats.tactics.highest.rating, lowest: stats.tactics.lowest?.rating }
        : undefined,
      puzzleRushBest: stats.puzzle_rush?.best?.score,
      recentGames,
    };

    const top = [...modes].sort((a, b) => b.rating - a.rating)[0];
    cacheLife("minutes");
    return {
      ok: true,
      identity: {
        username: player.username,
        displayName: player.name?.trim() || player.username,
        avatarUrl: player.avatar,
        profileUrl: player.url,
        countryCode: countryCodeOf(player.country),
        joinedAt: player.joined,
      },
      highlights: top ? [{ label: `${top.mode} rating`, value: String(top.rating) }] : [],
      data,
    };
  } catch (err) {
    cacheLife("seconds");
    if (err instanceof NotFoundError) {
      return { ok: false, error: "not_found", message: `No chess.com player named “${username}”.` };
    }
    console.error("[chesscom]", err);
    return {
      ok: false,
      error: "upstream_error",
      message: "chess.com didn't respond. Try again in a minute.",
    };
  }
}
