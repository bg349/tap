import "server-only";
import { SHELVED_IN } from "@/lib/providers/shelved";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildRecap, modeBreakdown, type Recap } from "@/lib/feed/recap";
import { currentTime } from "@/lib/feed/time";
import { dayKey } from "@/lib/feed/streaks";
import { loadFriendships, type Person } from "./queries";

export type LbRange = "today" | "week" | "month" | "all";
export type LbCategory = "overall" | "music" | "chess" | "films" | "reddit" | "duolingo";

export const LB_RANGES: { id: LbRange; label: string; days: number | null }[] = [
  { id: "today", label: "Today", days: 1 },
  { id: "week", label: "Week", days: 7 },
  { id: "month", label: "Month", days: 30 },
  { id: "all", label: "All time", days: null },
];

export const LB_CATEGORIES: { id: LbCategory; label: string; emoji: string; source?: string; unit: string }[] = [
  { id: "overall", label: "Overall", emoji: "🏆", unit: "taps" },
  { id: "music", label: "Music", emoji: "🎧", source: "lastfm", unit: "songs" },
  { id: "chess", label: "Chess", emoji: "♟️", source: "chesscom", unit: "wins" },
  { id: "films", label: "Films", emoji: "🎬", source: "letterboxd", unit: "films" },
  { id: "reddit", label: "Reddit", emoji: "💬", source: "reddit", unit: "posts & comments" },
  { id: "duolingo", label: "Duolingo", emoji: "🦉", source: "duolingo", unit: "day streak" },
];

export interface LbRow {
  person: Person;
  isMe: boolean;
  score: number;
  sub: string;
}

function metric(cat: LbCategory, r: Recap): { score: number; sub: string } {
  switch (cat) {
    case "overall":
      return { score: r.total, sub: `${r.activeDays} active day${r.activeDays === 1 ? "" : "s"}` };
    case "music":
      return { score: r.songs, sub: r.topArtists[0] ? `Most played: ${r.topArtists[0].name}` : "" };
    case "chess":
      return {
        score: r.chess?.wins ?? 0,
        sub: r.chess ? modeBreakdown(r.chess.modes) || `${r.chess.games} games` : "",
      };
    case "films":
      return { score: r.films.count, sub: r.films.avgRating != null ? `avg ★ ${r.films.avgRating}` : "" };
    case "reddit":
      return {
        score: (r.reddit?.posts ?? 0) + (r.reddit?.comments ?? 0),
        sub: r.reddit ? `${r.reddit.posts} posts · ${r.reddit.comments} comments` : "",
      };
    case "duolingo":
      return { score: r.duolingo?.streak ?? 0, sub: r.duolingo ? `${r.duolingo.sessions} sessions` : "" };
  }
}

/** Start of the current day in a timezone (DST-safe), as epoch ms. Same day boundary as TapCap and streaks. */
function startOfDay(now: number, tz: string): number {
  const [y, m, d] = dayKey(now, tz).split("-").map(Number);
  const wall = Date.UTC(y, m - 1, d);
  const offset = (t: number) => {
    const p = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    }).formatToParts(new Date(t));
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value ?? 0);
    return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - Math.floor(t / 1000) * 1000;
  };
  let t = wall - offset(wall);
  t = wall - offset(t);
  return t;
}

/**
 * Friends-only leaderboard. Only you and accepted friends are queried, and RLS on `items`
 * already hides paused apps, paused sharing and audience-restricted items from the viewer.
 */
export async function loadLeaderboard(
  supabase: SupabaseClient,
  me: Person,
  range: LbRange,
  /** Limit the board to these friend ids (plus you), e.g. one friend group. */
  only?: Set<string>,
  tz = "UTC",
): Promise<{ boards: Record<LbCategory, LbRow[]>; friendCount: number }> {
  const { friends } = await loadFriendships(supabase, me.id);
  // Separate read so the board keeps working before the opt-out column exists.
  const { data: hiddenRows } = await supabase
    .from("profiles").select("id").eq("hide_from_leaderboards", true).in("id", friends.map((f) => f.person.id));
  const hidden = new Set((hiddenRows ?? []).map((r) => r.id as string));
  const people = [me, ...friends.map((f) => f.person).filter((p) => !hidden.has(p.id) && (!only || only.has(p.id)))];
  const days = LB_RANGES.find((r) => r.id === range)?.days ?? null;

  let q = supabase
    .from("items")
    .select("user_id,source,kind,title,detail,payload,occurred_at").not("source", "in", SHELVED_IN)
    .in("user_id", people.map((p) => p.id))
    .order("occurred_at", { ascending: false })
    .limit(6000);
  if (range === "today") q = q.gte("occurred_at", new Date(startOfDay(currentTime(), tz)).toISOString());
  else if (days) q = q.gte("occurred_at", new Date(currentTime() - days * 86_400_000).toISOString());
  const { data } = await q;

  const byUser = new Map<string, Recap>();
  const grouped = new Map<string, NonNullable<typeof data>>();
  for (const r of data ?? []) {
    const list = grouped.get(r.user_id) ?? [];
    list.push(r);
    grouped.set(r.user_id, list);
  }
  for (const [uid, rows] of grouped) {
    byUser.set(
      uid,
      buildRecap(
        rows.map((r) => ({
          id: "", source: r.source, kind: r.kind, title: r.title, detail: r.detail,
          payload: (r.payload ?? {}) as Record<string, unknown>, occurredAt: r.occurred_at,
        })),
      ),
    );
  }

  const boards = {} as Record<LbCategory, LbRow[]>;
  for (const c of LB_CATEGORIES) {
    boards[c.id] = people
      .map((person) => {
        const recap = byUser.get(person.id);
        const m = recap ? metric(c.id, recap) : { score: 0, sub: "" };
        return { person, isMe: person.id === me.id, ...m };
      })
      .filter((r) => r.score > 0 || r.isMe)
      .sort((a, b) => b.score - a.score || a.person.displayName.localeCompare(b.person.displayName));
  }
  return { boards, friendCount: people.length - 1 };
}
