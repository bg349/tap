/** Parses the text Wordle copies when you press Share. Pure, so it is easy to test. */
export interface WordleResult {
  number: number;
  /** Guesses used, or null when the puzzle was not solved (shown as X/6). */
  guesses: number | null;
  hard: boolean;
  /** One string per guess row, each character g (green), y (yellow) or b (miss). */
  rows: string[];
}

const SQUARES: Record<string, "g" | "y" | "b"> = { "🟩": "g", "🟨": "y", "⬛": "b", "⬜": "b", "🟦": "g", "🟧": "y" };

export function parseWordle(input: string): WordleResult | null {
  const text = input.replace(/\r/g, "").trim();
  const head = text.match(/Wordle\s+([\d,.\s]*\d)\s+([1-6X])\s*\/\s*6(\*?)/i);
  if (!head) return null;
  const number = Number(head[1].replace(/[,.\s]/g, ""));
  if (!Number.isInteger(number) || number < 1 || number > 100_000) return null;
  const rows: string[] = [];
  for (const line of text.slice((head.index ?? 0) + head[0].length).split("\n")) {
    const chars = [...line.trim().replace(/\uFE0F/g, "")];
    if (!chars.length) continue;
    if (!chars.every((c) => c in SQUARES)) continue;
    if (chars.length !== 5) return null;
    rows.push(chars.map((c) => SQUARES[c]).join(""));
  }
  if (rows.length < 1 || rows.length > 6) return null;
  const solved = head[2].toUpperCase() !== "X";
  const guesses = solved ? Number(head[2]) : null;
  if (solved && (rows.length !== guesses || rows[rows.length - 1] !== "ggggg")) return null;
  if (!solved && rows.length !== 6) return null;
  return { number, guesses, hard: head[3] === "*", rows };
}

/** Wordle puzzle #0 was 2021-06-19. Returns that puzzle's calendar date (UTC midnight). */
export function wordleDate(number: number): Date {
  return new Date(Date.UTC(2021, 5, 19) + number * 86_400_000);
}

export const wordleLine = (r: Pick<WordleResult, "number" | "guesses" | "hard">) => `Wordle ${r.number.toLocaleString("en-US")} ${r.guesses ?? "X"}/6${r.hard ? "*" : ""}`;
