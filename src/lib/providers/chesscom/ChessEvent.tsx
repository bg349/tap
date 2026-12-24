import { EventBlock } from "@/components/feed/EventBlock";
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
  return (
    <EventBlock
      accent={TONE[outcome]}
      tile={
        <span
          className="grid size-[60px] shrink-0 place-items-center rounded-xl text-2xl font-extrabold text-white shadow-lg ring-1 ring-white/10"
          style={{ background: `linear-gradient(145deg, color-mix(in srgb, ${TONE[outcome]} 90%, #fff), color-mix(in srgb, ${TONE[outcome]} 60%, #000))` }}
        >
          {outcome === "win" ? "W" : outcome === "loss" ? "L" : "½"}
        </span>
      }
      title={<span className="inline-flex flex-wrap items-center gap-2">{item.title}<ModeBadge mode={p.timeClass} /><StreakBadge streak={p.streak} /></span>}
      sub={`${word} by ${resultWord(String(p.result ?? ""))}${p.opponentRating != null ? ` · vs ${p.opponentRating}` : ""}`}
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
