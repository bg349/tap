import type { FeedItem } from "../types";
import { modeName, resultWord } from "./events";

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

/** One chess.com row in the feed: a finished game or a rating milestone. */
export function ChessEvent({ item }: { item: FeedItem }) {
  const p = item.payload as Record<string, string | number | boolean | null>;
  const url = typeof p.url === "string" ? p.url : undefined;

  if (item.kind === "milestone") {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-[var(--surface-2)] p-4">
        <span className="text-2xl" aria-hidden>🏆</span>
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-semibold">
            <span className="truncate">{item.title}</span>
            <ModeBadge mode={p.timeClass} />
          </div>
          <div className="text-sm text-[var(--muted)]">{item.detail}</div>
        </div>
      </div>
    );
  }

  const outcome = (p.outcome as keyof typeof TONE) ?? "draw";
  const delta = typeof p.delta === "number" ? p.delta : null;
  const word = outcome === "win" ? "Won" : outcome === "loss" ? "Lost" : "Draw";
  const body = (
    <div className="flex items-center gap-3 rounded-2xl bg-[var(--surface-2)] p-4">
      <span
        className="grid size-11 shrink-0 place-items-center rounded-xl text-sm font-bold text-white"
        style={{ background: TONE[outcome] }}
      >
        {outcome === "win" ? "W" : outcome === "loss" ? "L" : "D"}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 font-semibold">
          <span className="truncate">{item.title}</span>
          <ModeBadge mode={p.timeClass} />
        </div>
        <div className="truncate text-sm text-[var(--muted)]">
          {word} by {resultWord(String(p.result ?? ""))} · vs {p.opponentRating}
        </div>
      </div>
      <div className="text-right">
        <div className="font-semibold tabular-nums">{p.rating}</div>
        {delta !== null && delta !== 0 && (
          <div className="text-xs font-medium tabular-nums" style={{ color: delta > 0 ? "var(--win)" : "var(--loss)" }}>
            {delta > 0 ? "▲" : "▼"} {Math.abs(delta)}
          </div>
        )}
      </div>
    </div>
  );
  return url ? (
    <a href={url} target="_blank" rel="noreferrer" className="block transition-opacity hover:opacity-90">
      {body}
    </a>
  ) : (
    body
  );
}
