import type { FeedItem } from "@/lib/providers/types";
import { buildRecap } from "./recap";
import { dayKey, isValidTz } from "./streaks";

export interface Slide {
  id: string;
  emoji: string;
  label: string;
  big: string;
  sub?: string;
  lines?: string[];
  /** Optional numbers the viewer draws as visuals (board, stars, flame). */
  wld?: [number, number, number];
  net?: number;
  stars?: number;
  days?: number;
}
export interface Story {
  userId: string;
  handle: string;
  name: string;
  avatarUrl?: string | null;
  /** Changes whenever new activity lands, so "seen" can be tracked locally. */
  sig: string;
  slides: Slide[];
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Pure: a person's feed items (already RLS-filtered) -> today's story slides. Empty when nothing today. */
export function buildSlides(items: FeedItem[], tz: string, streak: number, now = Date.now()): Slide[] {
  const zone = isValidTz(tz) ? tz : "UTC";
  const today = dayKey(now, zone);
  const todays = items.filter((i) => dayKey(i.occurredAt, zone) === today);
  if (!todays.length) return [];
  const r = buildRecap(todays);
  const slides: Slide[] = [
    { id: "intro", emoji: "✨", label: "Today", big: plural(r.total, "update"), sub: `across ${plural(r.sources.length, "app")}` },
  ];
  if (r.songs) {
    slides.push({
      id: "music", emoji: "🎧", label: "Listening", big: plural(r.songs, "song"),
      sub: r.topArtists[0] ? `Most played: ${r.topArtists[0].name}` : undefined,
      lines: r.topTracks.slice(0, 3).map((t) => (t.sub ? `${t.name} · ${t.sub}` : t.name)),
    });
  }
  if (r.chess) {
    const c = r.chess;
    slides.push({
      id: "chess", emoji: "♟️", label: "Chess", big: plural(c.games, "game"),
      sub: `${c.wins}W · ${c.losses}L · ${c.draws}D`,
      wld: [c.wins, c.losses, c.draws], net: c.netRating,
      lines: [c.netRating ? `${c.netRating > 0 ? "+" : ""}${c.netRating} rating today` : "", c.bestRating ? `Peak ${c.bestRating}` : ""].filter(Boolean),
    });
  }
  if (r.films.count) {
    slides.push({
      id: "film", emoji: "🎬", label: "Films", big: plural(r.films.count, "film"),
      sub: r.films.avgRating ? `Average ${r.films.avgRating}★` : undefined, lines: r.films.titles, stars: r.films.avgRating ?? undefined,
    });
  }
  if (r.reddit) {
    slides.push({ id: "reddit", emoji: "💬", label: "Reddit", big: plural(r.reddit.posts + r.reddit.comments, "contribution"), sub: `${plural(r.reddit.posts, "post")} · ${plural(r.reddit.comments, "comment")}` });
  }
  if (r.duolingo) {
    slides.push({ id: "duo", emoji: "🦉", label: "Duolingo", big: plural(r.duolingo.sessions, "lesson"), sub: r.duolingo.streak ? `${r.duolingo.streak}-day streak` : undefined });
  }
  if (streak >= 2) slides.push({ id: "streak", emoji: "🔥", label: "Streak", big: `${streak} days`, sub: "active on Tap in a row", days: streak });
  return slides;
}

export function storySig(items: FeedItem[]): string {
  let latest = 0;
  for (const i of items) latest = Math.max(latest, new Date(i.occurredAt).getTime());
  return `${items.length}:${latest}`;
}
