import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedEvent, Provider } from "../types";

const ACCENT = "#6aaa64";
const COLORS: Record<string, string> = { g: "#6aaa64", y: "#c9b458", b: "#3a3a3c" };

/** Wordle has no public API, so people share each result from the Wordle app; it is switched on once pending-sql/wordle.sql has run (set WORDLE_ENABLED=1). */
export const wordleEnabled = () => process.env.WORDLE_ENABLED === "1";

export function WordleGrid({ rows, size = 14 }: { rows: string[]; size?: number }) {
  return (
    <div aria-label="Wordle guesses" className="inline-grid gap-[3px]">
      {rows.map((row, i) => (
        <div key={i} className="flex gap-[3px]">
          {[...row].map((c, j) => (
            <span key={j} className="rounded-[3px]" style={{ width: size, height: size, background: COLORS[c] ?? COLORS.b }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export const wordle: Provider<{ name: string }> = {
  id: "wordle",
  name: "Wordle",
  accent: ACCENT,
  accountLabel: "Tap username",
  accountPlaceholder: "",
  normalizeAccount: (i) => i.trim(),
  validateAccount: (i) => (i.trim() ? null : "Missing username."),
  async fetchAccount(name) {
    return { ok: true, identity: { username: name, displayName: name, profileUrl: "https://www.nytimes.com/games/wordle/index.html" }, highlights: [], data: { name } };
  },
  /** Results are pasted by their owner, so there is nothing to fetch. */
  async fetchEvents(): Promise<FeedEvent[]> {
    return [];
  },
  renderEvent(item) {
    const rows = Array.isArray(item.payload.rows) ? (item.payload.rows as string[]) : [];
    const streak = typeof item.payload.streak === "number" ? item.payload.streak : 0;
    return (
      <EventBlock
        accent={ACCENT}
        icon="W"
        eyebrow="Wordle"
        title={item.title}
        sub={[item.detail, streak > 1 ? `${streak} day streak 🔥` : null].filter(Boolean).join(" · ") || undefined}
        trailing={rows.length ? <WordleGrid rows={rows} size={11} /> : undefined}
      />
    );
  },
  renderSection: () => <p className="text-sm text-[var(--muted)]">Share your Wordle results and friends see your guesses.</p>,
};
