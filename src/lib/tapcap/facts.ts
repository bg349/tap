import type { FeedItem } from "@/lib/providers/types";
import type { Recap } from "@/lib/feed/recap";
import type { Slide } from "@/lib/feed/stories";

/**
 * True, plain facts for a day's TapCap, taken only from the person's own synced items.
 * Nothing here invents or estimates: a fact appears only when the data really says it.
 */
type Fact = { label: string; text: string };
const plural = (n: number, w: string, many = `${w}s`) => `${n} ${n === 1 ? w : many}`;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function musicExtras(r: Pick<Recap, "topArtists">, top: { title: string; artist: string; n: number } | undefined): Fact[] {
  const out: Fact[] = [];
  if (top && top.n >= 3) out.push({ label: "On repeat", text: `${clip(top.title, 34)} · ${top.n} plays` });
  const names = r.topArtists.filter((a) => a.count >= 1).slice(0, 3).map((a) => a.name);
  if (names.length >= 2) out.push({ label: "Artists", text: names.join(" · ") });
  return out;
}
export function musicHeadline(r: Pick<Recap, "topArtists" | "songs">, top: { artist: string } | undefined): string | undefined {
  const a = r.topArtists[0];
  if (a && a.count >= 6) return `${a.name} on repeat`;
  if (r.songs >= 40) return `${r.songs} songs deep`;
  return top && r.songs >= 15 ? "Headphones day" : undefined;
}

type Games = NonNullable<Recap["chess"]>;
export function chessExtras(games: FeedItem[], c: Games): Fact[] {
  const out: Fact[] = [];
  const p = (i: FeedItem) => i.payload as Record<string, unknown>;
  const streak = Math.max(0, ...games.map((g) => num(p(g).streak) ?? 0));
  if (streak >= 3) out.push({ label: "Win streak", text: `${streak} in a row` });
  // The strongest opponent beaten: only the rating, never the opponent's name, since the picture gets shared.
  const best = Math.max(0, ...games.filter((g) => p(g).outcome === "win").map((g) => num(p(g).opponentRating) ?? 0));
  if (best > 0) out.push({ label: "Best win", text: `against a ${best}` });
  // Rating points are only comparable inside one time control, so a mixed day shows no rating row.
  if (c.netRating > 0 && c.modes.length === 1) out.push({ label: "Rating", text: `${c.netRating > 0 ? "+" : ""}${c.netRating} today${c.bestRating ? ` · peak ${c.bestRating}` : ""}` });
  const openings = new Map<string, number>();
  for (const g of games) { const o = p(g).opening; if (typeof o === "string" && o) openings.set(o, (openings.get(o) ?? 0) + 1); }
  const fav = [...openings.entries()].sort((a, b) => b[1] - a[1])[0];
  if (fav && (fav[1] >= 2 || games.length === 1)) out.push({ label: "Opening", text: fav[0] });
  return out;
}
export function chessHeadline(c: Games): string | undefined {
  if (c.wins >= 3 && c.wins > c.losses) return `${c.wins} wins on the board`;
  if (c.netRating >= 15 && c.modes.length === 1) return `Up ${c.netRating} rating points`;
  if (c.games >= 8) return "A long day at the board";
  return undefined;
}

const clip = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Slides for apps that had none: games, Wordle, workouts, streams, posts, videos. Pure. */
export function otherAppSlides(todays: FeedItem[], idOf: (pred: (i: FeedItem) => boolean) => string | undefined): Slide[] {
  const out: Slide[] = [];
  const by = (source: string) => todays.filter((i) => i.source === source);
  const META: Record<string, { emoji: string; label: string }> = {
    steam: { emoji: "🎮", label: "Steam" }, xbox: { emoji: "🎮", label: "Xbox" }, bluesky: { emoji: "🦋", label: "Bluesky" },
    mastodon: { emoji: "🐘", label: "Mastodon" }, youtube: { emoji: "▶️", label: "YouTube" },
  };
  const meta = (source: string) => META[source] ?? { emoji: "✨", label: source };

  for (const source of ["steam", "xbox"] as const) {
    const rows = by(source).filter((i) => i.kind === "played" || i.kind === "playing");
    if (!rows.length) continue;
    const games = [...new Map(rows.map((i) => [i.title.toLowerCase(), i])).values()];
    const first = games[0];
    const extra: Fact[] = [];
    const total = /·\s*([\d.,]+h(?: \d+m)?|[\d.,]+ ?hours?) total/.exec(first.detail ?? "")?.[1];
    if (source === "steam" && total) extra.push({ label: "Playtime", text: `${total} in ${clip(first.title, 28)} so far` });
    const ach = /(\d+) of (\d+) achievements/.exec(first.detail ?? "");
    if (source === "xbox" && ach) extra.push({ label: "Achievements", text: `${ach[1]} of ${ach[2]} in ${clip(first.title, 28)}` });
    const m = meta(source);
    out.push({
      id: source, emoji: m.emoji, label: m.label, big: games.length === 1 ? clip(first.title, 28) : plural(games.length, "game"),
      sub: games.length === 1 ? "played today" : games.slice(0, 2).map((g) => clip(g.title, 22)).join(" · "),
      lines: games.slice(0, 3).map((g) => g.title), extra, itemId: idOf((i) => i.source === source),
      headline: games.length >= 3 ? `${games.length} games in one day` : undefined,
    });
  }

  const wordle = by("wordle").sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))[0];
  if (wordle) {
    const p = wordle.payload as Record<string, unknown>;
    const guesses = num(p.guesses), streak = num(p.streak);
    out.push({
      id: "wordle", emoji: "🟩", label: "Wordle", big: /^Wordle\s+([\d,]+)\s+(\S+)/.exec(wordle.title)?.slice(1).reverse().join(" · No. ") ?? wordle.title, sub: wordle.detail ?? undefined, itemId: wordle.id,
      extra: streak && streak >= 2 ? [{ label: "Streak", text: `${streak} days solved in a row` }] : [],
      headline: guesses !== null && guesses <= 3 ? `Wordle in ${guesses}` : undefined,
    });
  }

  const workouts = by("hevy").filter((i) => i.kind === "workout");
  if (workouts.length) {
    const w = workouts[0], p = w.payload as Record<string, unknown>;
    const top = Array.isArray(p.top) ? (p.top as unknown[]).filter((x): x is string => typeof x === "string") : [];
    out.push({
      id: "hevy", emoji: "🏋️", label: "Workout", big: workouts.length === 1 ? clip(w.title, 28) : plural(workouts.length, "workout"),
      sub: workouts.length === 1 ? w.detail ?? undefined : undefined, lines: top.slice(0, 3), extra: top.length && workouts.length === 1 ? [{ label: "Lifts", text: top.slice(0, 3).join(", ") }] : [],
      itemId: w.id, headline: "Got the workout in",
    });
  }

  const tw = by("twitch");
  if (tw.length) {
    const streams = tw.filter((i) => i.kind === "broadcast" || i.kind === "live"), clips = tw.filter((i) => i.kind === "clip");
    const lead = streams[0] ?? clips[0];
    out.push({
      id: "twitch", emoji: "📺", label: "Twitch", big: streams.length ? plural(streams.length, "stream") : plural(clips.length, "clip"),
      sub: lead.detail ?? undefined, lines: [lead.title], itemId: lead.id,
      extra: streams.length && clips.length ? [{ label: "Clips", text: plural(clips.length, "new clip") }] : [],
    });
  }

  for (const [source, noun] of [["bluesky", "post"], ["mastodon", "post"], ["youtube", "video"]] as const) {
    const rows = by(source);
    if (!rows.length) continue;
    const m = meta(source);
    out.push({ id: source, emoji: m.emoji, label: m.label, big: plural(rows.length, noun), lines: rows.slice(0, 2).map((i) => clip(i.title, 80)), itemId: rows[0].id });
  }
  return out;
}
