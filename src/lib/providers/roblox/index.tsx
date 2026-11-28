import type { FeedEvent, Provider } from "../types";
import { fetchRobloxBadges, fetchRobloxPresence, idFor, fetchRobloxProfile, fetchRobloxSessions, type RobloxProfile } from "./api";

const WINDOW_DAYS = 30;

export const roblox: Provider<RobloxProfile> = {
  id: "roblox",
  name: "Roblox",
  accent: "#e2231a",
  accountLabel: "Roblox username",
  accountPlaceholder: "e.g. Builderman",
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

  async fetchEvents(username): Promise<FeedEvent[]> {
    // Only the id is needed here; the full profile (avatar, friends) cost 4 extra calls and
    // pushed the sync past its time limit, so it kept failing and backing off.
    const uid = await idFor(username);
    if (!uid) return [];
    const since = Date.now() - WINDOW_DAYS * 86_400_000;
    // Live status must not depend on badges: if the badge lookup fails, still report "playing now".
    let badgeErr: unknown = null;
    const badges = await fetchRobloxBadges(uid).then((l) => l.filter((b) => b.at >= since)).catch((e) => { badgeErr = e; return []; });
    const events: FeedEvent[] = badges.map((b) => ({
      externalId: `rb-${b.id}`,
      kind: "badge",
      title: `Earned “${b.name}”`,
      detail: b.description || undefined,
      payload: { url: b.url },
      occurredAt: new Date(b.at).toISOString(),
    }));
    // Game sessions and live status are best effort: a failure here must not lose the badges.
    const [sessions, live] = await Promise.all([Promise.race([fetchRobloxSessions(badges.slice(0, 12)), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("slow")), 4000))]).catch(() => []), fetchRobloxPresence(uid)]);
    for (const s of sessions) {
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
    if (live) {
      const now = new Date().toISOString();
      events.push({ externalId: `rb-live-${live.game}-${Math.floor(Date.now() / 600_000)}`, kind: "playing", title: live.game, detail: "Playing now on Roblox", payload: { url: live.url }, occurredAt: now });
    }
    if (badgeErr && !live) throw badgeErr;
    return events;
  },

  renderEvent: (item) => {
    const image = typeof item.payload.image === "string" ? item.payload.image : null;
    const game = item.kind === "played" || item.kind === "playing";
    const url = typeof item.payload.url === "string" ? item.payload.url : undefined;
    const body = (
      <>
        {game && image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" loading="lazy" className="size-10 shrink-0 rounded-xl object-cover" />
        ) : (
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#e2231a] text-lg text-white" aria-hidden>{game ? "🧱" : "🏅"}</span>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{item.title}</div>
          {item.detail && <div className="truncate text-sm text-[var(--muted)]">{item.detail}</div>}
        </div>
      </>
    );
    return url ? (
      <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl bg-[var(--surface-2)] p-4 transition hover:bg-[var(--surface-3,var(--surface-2))]">{body}</a>
    ) : (
      <div className="flex items-center gap-3 rounded-2xl bg-[var(--surface-2)] p-4">{body}</div>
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
