import type { FeedEvent, Provider } from "../types";
import { fetchRedditActivity, fetchRedditProfile, type RedditProfile } from "./api";

const WINDOW_DAYS = 14;

export const reddit: Provider<RedditProfile> = {
  id: "reddit",
  name: "Reddit",
  accent: "#ff4500",
  accountLabel: "Reddit username",
  accountPlaceholder: "e.g. spez",
  normalizeAccount(input) {
    const fromUrl = input.match(/reddit\.com\/(?:u|user)\/([^/?#]+)/i)?.[1];
    return decodeURIComponent(fromUrl ?? input).trim().replace(/^\/?u\//i, "").replace(/^@/, "").toLowerCase();
  },
  validateAccount(input) {
    const u = this.normalizeAccount(input);
    if (!u) return "Enter a username.";
    if (!/^[a-z0-9_-]{3,20}$/.test(u)) return "That doesn't look like a Reddit username.";
    return null;
  },

  async fetchAccount(username) {
    try {
      const p = await fetchRedditProfile(username);
      if (!p) return { ok: false, error: "not_found", message: "No Reddit account with that username." };
      return {
        ok: true,
        identity: {
          username: p.username,
          displayName: `u/${p.username}`,
          avatarUrl: p.avatar,
          profileUrl: p.url,
          joinedAt: p.createdAt ?? undefined,
        },
        highlights: [{ label: "Karma", value: p.karma.toLocaleString("en-US") }],
        data: p,
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "Reddit couldn't be reached right now." };
    }
  },

  async fetchEvents(username): Promise<FeedEvent[]> {
    const since = Date.now() - WINDOW_DAYS * 86_400_000;
    const items = (await fetchRedditActivity(username)).filter((a) => a.at >= since);
    return items.map((a) => ({
      externalId: a.id,
      kind: a.kind,
      title: a.kind === "post" ? a.title || "Posted on Reddit" : `Commented on “${a.title || "a post"}”`,
      detail: [a.subreddit && `r/${a.subreddit}`, a.score !== null && `${a.score} points`].filter(Boolean).join(" · ") || undefined,
      payload: { url: a.url, subreddit: a.subreddit, snippet: a.snippet, score: a.score },
      occurredAt: new Date(a.at).toISOString(),
    }));
  },

  renderEvent: (item) => {
    const url = typeof item.payload.url === "string" ? item.payload.url : undefined;
    const snippet = typeof item.payload.snippet === "string" ? item.payload.snippet : "";
    const body = (
      <>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#ff4500] text-lg font-bold text-white" aria-hidden>r/</span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{item.title}</div>
          {item.detail && <div className="truncate text-sm text-[var(--muted)]">{item.detail}</div>}
          {snippet && <div className="mt-1 line-clamp-2 text-sm text-[var(--muted)]">“{snippet}”</div>}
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
      <li className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
        <span className="text-[var(--muted)]">Karma</span>
        <span className="font-semibold tabular-nums">{data.karma.toLocaleString("en-US")}</span>
      </li>
      {data.createdAt && (
        <li className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">Redditor since</span>
          <span className="font-semibold">{new Date(data.createdAt * 1000).getFullYear()}</span>
        </li>
      )}
    </ul>
  ),
};
