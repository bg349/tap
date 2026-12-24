import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedEvent, PriorItem, Provider, SyncContext } from "../types";
import { isLive } from "@/components/feed/activity";
import { LiveSince } from "@/components/feed/LiveSince";
import { robloxArt } from "./art";
import { fmtDuration } from "@/lib/feed/duration";
import { fetchRobloxBadges, fetchRobloxPresence, idFor, type RobloxPresence, fetchRobloxProfile, fetchRobloxSessions, fetchGameIcon, badgeGame, type RobloxProfile } from "./api";

const WINDOW_DAYS = 30;

/** Seen offline this many checks in a row (about a minute apart) = the session is over. */
const MISSES_TO_END = 2;
/** If the open session wasn't refreshed for this long (sync was down), close it at the last time seen. */
const STALE_MS = 20 * 60_000;

function closeEvent(open: PriorItem): FeedEvent {
  const start = open.payload.start as number;
  const end = new Date(open.occurred_at).getTime();
  const ms = Math.max(0, end - start);
  return {
    externalId: open.external_id,
    kind: "played",
    title: open.title,
    detail: ms < 60_000 ? "Quick session" : `Played for ${fmtDuration(ms)}`,
    payload: { url: open.payload.url, image: open.payload.image, start, end, minutes: Math.round(ms / 60_000) },
    occurredAt: open.occurred_at,
  };
}

/**
 * Turns what presence says now plus the open session from last time into feed events. A session
 * starts the first time we see you in a game, refreshes while you stay, ends after two offline
 * checks (or a game switch), and is then stored with its real length. Start time is accurate to
 * about the sync interval. An "unknown" answer (Roblox refused, no cookie) changes nothing.
 */
export function trackSession(live: RobloxPresence, open: PriorItem | null, now: number, icon?: string | null): FeedEvent[] {
  const openOk = open && typeof open.payload.start === "number" ? open : null;
  if (live.state === "unknown") return [];
  const lastSeen = openOk ? new Date(openOk.occurred_at).getTime() : 0;
  if (live.state === "offline") {
    if (!openOk) return [];
    const misses = (typeof openOk.payload.misses === "number" ? openOk.payload.misses : 0) + 1;
    if (misses >= MISSES_TO_END || now - lastSeen > STALE_MS) return [closeEvent(openOk)];
    return [{ externalId: openOk.external_id, kind: "playing", title: openOk.title, detail: "Playing now on Roblox", payload: { ...openOk.payload, misses }, occurredAt: openOk.occurred_at }];
  }
  const out: FeedEvent[] = [];
  const sameGame = openOk && openOk.payload.key === live.key && now - lastSeen <= STALE_MS;
  if (openOk && !sameGame) out.push(closeEvent(openOk));
  const start = sameGame ? (openOk.payload.start as number) : now;
  out.push({
    externalId: sameGame ? openOk.external_id : `rb-s-${now}`,
    kind: "playing",
    title: live.game,
    detail: "Playing now on Roblox",
    payload: { url: live.url, key: live.key, start, misses: 0, image: icon ?? (sameGame ? openOk.payload.image : undefined) },
    occurredAt: new Date(now).toISOString(),
  });
  return out;
}

export const roblox: Provider<RobloxProfile> = {
  id: "roblox",
  name: "Roblox",
  accent: "#e2231a",
  accountLabel: "Roblox username",
  accountPlaceholder: "e.g. Builderman",
  wantsContext: true,
  normalizeAccount(input) {
    return input.trim().replace(/^@/, "").toLowerCase();
  },
  validateAccount(input) {
    const u = this.normalizeAccount(input);
    if (!u) return "Enter a username.";
    if (!/^[a-z0-9_]{3,20}$/.test(u)) return "That doesn't look like a Roblox username.";
    return null;
  },

  async fetchAccount(username) {
    try {
      const p = await fetchRobloxProfile(username);
      if (!p) return { ok: false, error: "not_found", message: "No Roblox player with that username." };
      return {
        ok: true,
        identity: { username: p.username, displayName: p.displayName, avatarUrl: p.avatar, profileUrl: p.url, joinedAt: p.createdAt ?? undefined },
        highlights: p.friends === null ? [] : [{ label: "Friends", value: p.friends.toLocaleString("en-US") }],
        data: p,
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "Roblox couldn't be reached right now." };
    }
  },

  async fetchEvents(username, ctx?: SyncContext): Promise<FeedEvent[]> {
    // Only the id is needed here; the full profile (avatar, friends) cost 4 extra calls and
    // pushed the sync past its time limit, so it kept failing and backing off.
    const uid = await idFor(username);
    if (!uid) return [];
    const since = Date.now() - WINDOW_DAYS * 86_400_000;
    // Live status must not depend on badges: if the badge lookup fails, still report "playing now".
    let badgeErr: unknown = null;
    const badges = await fetchRobloxBadges(uid).then((l) => l.filter((b) => b.at >= since)).catch((e) => { badgeErr = e; return []; });
    const events: FeedEvent[] = [];
    // Game sessions and live status are best effort: a failure here must not lose the badges.
    const [sessions, live] = await Promise.all([Promise.race([fetchRobloxSessions(badges.slice(0, 12)), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("slow")), 4000))]).catch(() => []), fetchRobloxPresence(uid)]);
    // Badges say which game they came from when that was looked up for the sessions above (no extra request).
    const icons = new Map(sessions.filter((x) => x.image).map((x) => [x.universeId, x.image]));
    for (const b of badges) {
      const g = badgeGame(b.id);
      const image = g ? icons.get(g.universeId) : undefined;
      events.push({
        externalId: `rb-${b.id}`,
        kind: "badge",
        title: `Earned “${b.name}”`,
        detail: g ? `In ${g.name}` : b.description || undefined,
        payload: { url: b.url, ...(image ? { image } : {}), ...(g && b.description ? { about: b.description } : {}) },
        occurredAt: new Date(b.at).toISOString(),
      });
    }
    // Sessions Tap watched itself (exact start) beat the badge guesses for the same game.
    const tracked = (ctx?.recent ?? []).filter((r) => typeof r.payload.start === "number");
    for (const s of sessions) {
      if (tracked.some((t) => t.title === s.name && (t.payload.start as number) - 30 * 60_000 <= s.end && new Date(t.occurred_at).getTime() + 30 * 60_000 >= s.start)) continue;
      const mins = Math.round((s.end - s.start) / 60_000);
      events.push({
        externalId: `rb-play-${s.universeId}-${Math.floor(s.start / 60_000)}`,
        kind: "played",
        title: s.name,
        detail: `${mins >= 5 ? `About ${mins} min` : "Quick session"} · ${s.badges} badge${s.badges === 1 ? "" : "s"}`,
        payload: { url: s.url, image: s.image, minutes: mins },
        occurredAt: new Date(s.end).toISOString(),
      });
    }
    const openRow = ctx?.recent.find((r) => r.kind === "playing") ?? null;
    // Reuse the stored icon while the same game continues; only look it up when it is missing.
    const icon = live.state === "playing" && !(openRow && openRow.payload.key === live.key && openRow.payload.image) ? await fetchGameIcon(live.universeId, live.placeId) : null;
    events.push(...trackSession(live, openRow, Date.now(), icon));
    if (badgeErr && live.state !== "playing") throw badgeErr;
    return events;
  },

  renderEvent: (item) => {
    const game = item.kind === "played" || item.kind === "playing";
    const image = game || typeof item.payload.image === "string" ? robloxArt(item.payload) : null;
    const about = !game && typeof item.payload.about === "string" ? item.payload.about : null;
    const url = typeof item.payload.url === "string" ? item.payload.url : undefined;
    const live = isLive("roblox", item.kind, item.occurredAt, item.now);
    return (
      <EventBlock
        accent="#e2231a"
        art={image}
        icon={game ? "🧱" : "🏅"}
        live={live}
        eyebrow={live ? "Playing now" : undefined}
        title={item.title}
        sub={live && typeof item.payload.start === "number" ? <>Playing for <LiveSince start={item.payload.start} /></> : item.kind === "playing" ? "Recent session" : item.detail}
        extra={about ? <p className="mt-0.5 line-clamp-2 text-[12px] text-[var(--muted)]">{about}</p> : undefined}
        href={url}
      />
    );
  },

  renderSection: (data) => (
    <ul className="grid gap-2">
      {data.friends !== null && (
        <li className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">Friends</span>
          <span className="font-semibold tabular-nums">{data.friends.toLocaleString("en-US")}</span>
        </li>
      )}
      {data.createdAt && (
        <li className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">On Roblox since</span>
          <span className="font-semibold">{new Date(data.createdAt * 1000).getFullYear()}</span>
        </li>
      )}
    </ul>
  ),
};
