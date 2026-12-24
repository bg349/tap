import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedItem } from "../types";
import { modeName, resultWord } from "./events";
import { boardCells, boardOf, isUpset, toughOpponent } from "./extras";

const TONE = { win: "var(--win)", loss: "var(--loss)", draw: "var(--draw-text)" } as const;

const MODE_ICON: Record<string, string> = { bullet: "•", blitz: "⚡", rapid: "◷", daily: "☀", classical: "♜" };

/** Small pill naming the time control, so bullet, blitz and rapid are told apart at a glance. */
export function ModeBadge({ mode }: { mode: unknown }) {
  if (typeof mode !== "string" || !mode) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)] ring-1 ring-[var(--border)]">
      <span aria-hidden>{MODE_ICON[mode] ?? "♟"}</span>
      {modeName(mode)}
    </span>
  );
}

/** "⚡ Upset" pill for beating someone rated 100+ higher. */
export function UpsetBadge({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[color-mix(in_srgb,#f5b301_18%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-[#f5b301] ring-1 ring-[color-mix(in_srgb,#f5b301_40%,transparent)]">
      <span aria-hidden>⚡</span>
      Upset
    </span>
  );
}

/** "🔥 4-win streak" pill, shown only for 2+ wins in a row. */
export function StreakBadge({ streak }: { streak: unknown }) {
  if (typeof streak !== "number" || streak < 2) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--win)_16%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--win)] ring-1 ring-[color-mix(in_srgb,var(--win)_35%,transparent)]">
      <span aria-hidden>🔥</span>
      {streak}-win streak
    </span>
  );
}

const DARK_SQUARES = Array.from({ length: 64 }, (_, i) => ({ x: i % 8, y: Math.floor(i / 8) }))
  .filter(({ x, y }) => (x + y) % 2)
  .map(({ x, y }) => `M${x * 10} ${y * 10}h10v10h-10z`)
  .join("");

const GLYPH: Record<string, string> = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

/** The final position as a small picture, drawn from the FEN's piece placement. Seen from the player's side. */
export function MiniBoard({ board, color, tone, mark }: { board: string; color: "white" | "black"; tone: string; mark: string }) {
  const cells = boardCells(board);
  const flip = color === "black";
  const rows = flip ? [...cells].reverse().map((r) => [...r].reverse()) : cells;
  return (
    <span className="relative size-[60px] shrink-0 rounded-xl p-[2px] shadow-lg" style={{ background: tone }}>
      <svg viewBox="0 0 80 80" role="img" aria-label="Final position of the game" className="block size-full rounded-[10px]">
        {/* Squares are two shapes (light board, one path for all 32 dark squares), not 64 rectangles: same picture, a fraction of the page weight. */}
        <rect width="80" height="80" fill="#f0d9b5" />
        <path d={DARK_SQUARES} fill="#b58863" />
        {rows.map((row, y) =>
          row.map((p, x) =>
            p ? (
              <text key={`${x}-${y}`} x={x * 10 + 5} y={y * 10 + 8.6} fontSize="10.5" textAnchor="middle" fill={p === p.toUpperCase() ? "#fff" : "#111"} stroke={p === p.toUpperCase() ? "#111" : "#fff"} strokeWidth="0.7" paintOrder="stroke">
                {GLYPH[p.toLowerCase()]}
              </text>
            ) : null,
          ),
        )}
      </svg>
      <span aria-hidden className="absolute -bottom-1 -right-1 grid size-[18px] place-items-center rounded-full text-[11px] font-extrabold text-white ring-2 ring-[var(--surface-2)]" style={{ background: tone }}>
        {mark}
      </span>
    </span>
  );
}

/** One chess.com row in the feed: a finished game or a rating milestone. */
export function ChessEvent({ item }: { item: FeedItem }) {
  const p = item.payload as Record<string, string | number | boolean | null>;
  const url = typeof p.url === "string" ? p.url : undefined;

  if (item.kind === "milestone") {
    return (
      <EventBlock
        accent="#f5b301"
        icon="🏆"
        eyebrow="New high"
        title={<span className="inline-flex flex-wrap items-center gap-2">{item.title}<ModeBadge mode={p.timeClass} /></span>}
        sub={item.detail}
      />
    );
  }

  const outcome = (p.outcome as keyof typeof TONE) ?? "draw";
  const delta = typeof p.delta === "number" ? p.delta : null;
  const word = outcome === "win" ? "Won" : outcome === "loss" ? "Lost" : "Draw";
  const board = boardOf(p.board);
  const opening = typeof p.opening === "string" && p.opening ? p.opening : null;
  const upset = p.rated !== false && isUpset(outcome, p.rating, p.opponentRating);
  const tough = p.rated !== false && toughOpponent(outcome, p.rating, p.opponentRating);
  const mark = outcome === "win" ? "W" : outcome === "loss" ? "L" : "½";
  return (
    <EventBlock
      accent={TONE[outcome]}
      tile={
        board ? (
          <MiniBoard board={board} color={p.color === "black" ? "black" : "white"} tone={TONE[outcome]} mark={mark} />
        ) : (
        <span
          className="grid size-[60px] shrink-0 place-items-center rounded-xl text-2xl font-extrabold text-white shadow-lg ring-1 ring-white/10"
          style={{ background: `linear-gradient(145deg, color-mix(in srgb, ${TONE[outcome]} 90%, #fff), color-mix(in srgb, ${TONE[outcome]} 60%, #000))` }}
        >
          {mark}
        </span>
        )
      }
      title={<span className="inline-flex flex-wrap items-center gap-2">{item.title}<ModeBadge mode={p.timeClass} /><UpsetBadge show={upset} /><StreakBadge streak={p.streak} /></span>}
      sub={`${word} by ${resultWord(String(p.result ?? ""))}${p.opponentRating != null ? ` · vs ${p.opponentRating}` : ""}`}
      extra={
        opening || tough ? (
          <p className="mt-0.5 truncate text-[12px] text-[var(--muted)]">
            {tough ? "Tough opponent" : ""}
            {tough && opening ? " · " : ""}
            {opening ? `♟ ${opening}` : ""}
          </p>
        ) : undefined
      }
      trailing={
        <div className="text-right leading-tight">
          <div className="text-lg font-extrabold tabular-nums">{p.rating}</div>
          {delta !== null && delta !== 0 && (
            <div className="text-xs font-semibold tabular-nums" style={{ color: delta > 0 ? "var(--win)" : "var(--loss)" }}>
              {delta > 0 ? "▲" : "▼"} {Math.abs(delta)}
            </div>
          )}
        </div>
      }
      href={url}
    />
  );
}
