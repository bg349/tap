/**
 * Extra chess details that both services already send with each game (no extra calls):
 * the opening played and the final position. Everything here is defensive, because the
 * text comes from outside and any piece may be missing.
 */

const OPENING_END = /^(Defen[cs]e|Opening|Game|Gambit|Attack|System|Variation|Countergambit)$/i;

/** "Sicilian Defense Open Najdorf Variation" -> "Sicilian Defense". Falls back to the first three words. */
function shorten(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const end = words.findIndex((w, i) => i > 0 && OPENING_END.test(w));
  const kept = end >= 0 ? words.slice(0, end + 1) : words.slice(0, 3);
  return kept.join(" ").slice(0, 32);
}

/** Lichess names look like "Sicilian Defense: Najdorf Variation". */
export function openingFromName(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const head = name.split(":")[0].trim();
  if (!head || /^(undefined|unknown)/i.test(head)) return null;
  return shorten(head);
}

/**
 * chess.com puts the opening in the PGN as [ECOUrl ".../openings/Italian-Game-Two-Knights-Defense-4.d3"]
 * (older games: a plain `eco` URL on the game). Move numbers end the name.
 */
export function openingFromChesscom(game: { pgn?: string; eco?: string }): string | null {
  const url =
    game.pgn?.match(/\[ECOUrl\s+"([^"]+)"\]/)?.[1] ??
    game.pgn?.match(/\[Opening\s+"([^"]+)"\]/)?.[1] ??
    game.eco;
  if (typeof url !== "string" || !url) return null;
  const slug = url.split("/openings/").pop()?.split(/[?#]/)[0] ?? url;
  const parts: string[] = [];
  for (const w of slug.split(/[-\s]+/)) {
    if (/^\d+\.|^\d+$/.test(w)) break;
    if (w) parts.push(w);
  }
  return parts.length ? shorten(parts.join(" ").replace(/\.\.\.$/, "")) : null;
}

const ROW = /^[pnbrqkPNBRQK1-8]{1,8}$/;

/** The piece-placement part of a FEN, or null if it isn't a valid 8x8 board. */
export function boardOf(fen: unknown): string | null {
  if (typeof fen !== "string") return null;
  const placement = fen.trim().split(" ")[0];
  const rows = placement.split("/");
  if (rows.length !== 8) return null;
  for (const r of rows) {
    if (!ROW.test(r)) return null;
    let n = 0;
    for (const ch of r) n += /\d/.test(ch) ? Number(ch) : 1;
    if (n !== 8) return null;
  }
  return placement;
}

/** 8 rows (top = rank 8) of 8 cells, each a piece letter or "". */
export function boardCells(placement: string): string[][] {
  return placement.split("/").map((row) => {
    const out: string[] = [];
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) out.push("");
      else out.push(ch);
    }
    return out;
  });
}

/** A win over someone rated at least this much higher counts as an upset. */
export const UPSET_GAP = 100;

export function isUpset(outcome: unknown, mine: unknown, theirs: unknown): boolean {
  return outcome === "win" && typeof mine === "number" && typeof theirs === "number" && theirs - mine >= UPSET_GAP;
}

/** Kind wording for a loss to a clearly stronger player; null otherwise. */
export function toughOpponent(outcome: unknown, mine: unknown, theirs: unknown): boolean {
  return outcome === "loss" && typeof mine === "number" && typeof theirs === "number" && theirs - mine >= UPSET_GAP;
}
