import "server-only";
import { SHELVED_IN } from "@/lib/providers/shelved";
import { LookupFailed } from "@/lib/feed/lookup";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildRecap, modeBreakdown, mostPlayedLine, type Recap } from "@/lib/feed/recap";
import { currentTime } from "@/lib/feed/time";
import { startOfDay } from "@/lib/feed/day";
import { readAllPages } from "@/lib/feed/pages";
import { keepVerified, unverifiedKeys } from "@/lib/feed/unverified";
import { loadFriendships, type Person } from "./queries";

export type LbRange = "today" | "week" | "month" | "all";
export type LbCategory = "overall" | "music" | "chess" | "films" | "reddit" | "duolingo";

export const LB_RANGES: { id: LbRange; label: string; days: number | null }[] = [
  { id: "today", label: "Today", days: 1 },
  { id: "week", label: "Week", days: 7 },
  { id: "month", label: "Month", days: 30 },
  { id: "all", label: "All time", days: null },
];

export const LB_CATEGORIES: { id: LbCategory; label: string; emoji: string; source?: string; unit: string; counts: string }[] = [
  { id: "overall", label: "Overall", emoji: "🏆", unit: "active days", counts: "Ranked by days you showed up (today: by apps you used), so a long playlist can't outweigh a chess game. Taps break ties. Only use one app? Its own tab is where you can lead." },
  { id: "music", label: "Music", emoji: "🎧", source: "listenbrainz", unit: "songs", counts: "Songs played, as logged by ListenBrainz." },
  { id: "chess", label: "Chess", emoji: "♟️", source: "chesscom", unit: "wins", counts: "Games won on chess.com or Lichess." },
  { id: "films", label: "Films", emoji: "🎬", source: "letterboxd", unit: "films", counts: "Films logged on Letterboxd." },
  { id: "reddit", label: "Reddit", emoji: "💬", source: "reddit", unit: "posts & comments", counts: "Posts and comments." },
  { id: "duolingo", label: "Duolingo", emoji: "🔥", source: "duolingo", unit: "day streak", counts: "Your current Duolingo streak. It doesn't change with the range." },
];

/** Overall's unit depends on the range: today there is only one day to show up on. */
export const lbUnit = (cat: LbCategory, range: LbRange) =>
  cat === "overall" && range === "today" ? "apps" : LB_CATEGORIES.find((c) => c.id === cat)!.unit;

export interface LbRow {
  person: Person;
  isMe: boolean;
  score: number;
  sub: string;
  /** Secondary order for equal scores (Overall: taps). Never changes the shared rank. */
  tie?: number;
}

function metric(cat: LbCategory, r: Recap, range: LbRange): { score: number; sub: string; tie?: number } {
  switch (cat) {
    case "overall": {
      // Same numbers as the profile: taps and active days. Rank by showing up, not by volume.
      const taps = `${r.total} ${r.total === 1 ? "tap" : "taps"}`;
      return range === "today"
        ? { score: r.sources.length, sub: taps, tie: r.total }
        : { score: r.activeDays, sub: taps, tie: r.total };
    }
    case "music":
      return { score: r.songs, sub: mostPlayedLine(r, "") };
    case "chess":
      return {
        score: r.chess?.wins ?? 0,
        sub: r.chess ? (r.chess.modes.length > 1 ? modeBreakdown(r.chess.modes) : `${r.chess.games} ${r.chess.games === 1 ? "game" : "games"}`) : "",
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
  const { friends, failed } = await loadFriendships(supabase, me.id);
  if (failed) throw new LookupFailed("your friends"); // a board of just you would be a false answer
  // Separate read so the board keeps working before the opt-out column exists.
  const { data: hiddenRows } = await supabase
    .from("profiles").select("id").eq("hide_from_leaderboards", true).in("id", friends.map((f) => f.person.id));
  const hidden = new Set((hiddenRows ?? []).map((r) => r.id as string));
  const people = [me, ...friends.map((f) => f.person).filter((p) => !hidden.has(p.id) && (!only || only.has(p.id)))];
  const days = LB_RANGES.find((r) => r.id === range)?.days ?? null;

  const since =
    range === "today" ? new Date(startOfDay(currentTime(), tz)).toISOString()
    : days ? new Date(currentTime() - days * 86_400_000).toISOString()
    : null;
  // Read in pages so a heavy listener can't crowd friends out once the board passes 1000 rows.
  const data = await readAllPages<{ user_id: string; source: string; kind: string; title: string; detail: string | null; payload: unknown; occurred_at: string }>((from, to) => {
    let q = supabase
      .from("items")
      .select("user_id,source,kind,title,detail,payload,occurred_at").not("source", "in", SHELVED_IN)
      .in("user_id", people.map((p) => p.id))
      .order("occurred_at", { ascending: false })
      .order("id");
    if (since) q = q.gte("occurred_at", since);
    return q.range(from, to);
  }, 8000);

  // Apps linked without proof are shown in the feed but never count toward a ranking.
  const counted = keepVerified(data, await unverifiedKeys(supabase, people.map((p) => p.id)));
  const byUser = new Map<string, Recap>();
  const grouped = new Map<string, typeof data>();
  for (const r of counted) {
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
        tz,
      ),
    );
  }

  const boards = {} as Record<LbCategory, LbRow[]>;
  for (const c of LB_CATEGORIES) {
    boards[c.id] = people
      .map((person) => {
        const recap = byUser.get(person.id);
        const m = recap ? metric(c.id, recap, range) : { score: 0, sub: "" };
        return { person, isMe: person.id === me.id, ...m };
      })
      .filter((r) => r.score > 0 || r.isMe)
      .sort((a, b) => b.score - a.score || (b.tie ?? 0) - (a.tie ?? 0) || a.person.displayName.localeCompare(b.person.displayName));
  }
  return { boards, friendCount: people.length - 1 };
}
