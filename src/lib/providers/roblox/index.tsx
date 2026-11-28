import type { FeedEvent, Provider } from "../types";
import { fetchRobloxBadges, fetchRobloxProfile, type RobloxProfile } from "./api";

const WINDOW_DAYS = 14;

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
    const p = await fetchRobloxProfile(username);
    if (!p) return [];
    const since = Date.now() - WINDOW_DAYS * 86_400_000;
    return (await fetchRobloxBadges(p.id))
      .filter((b) => b.at >= since)
      .map((b) => ({
        externalId: `rb-${b.id}`,
        kind: "badge",
        title: `Earned “${b.name}”`,
        detail: b.description || undefined,
        payload: { url: b.url },
        occurredAt: new Date(b.at).toISOString(),
      }));
  },

  renderEvent: (item) => {
    const url = typeof item.payload.url === "string" ? item.payload.url : undefined;
    const body = (
      <>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#e2231a] text-lg text-white" aria-hidden>🏅</span>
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
