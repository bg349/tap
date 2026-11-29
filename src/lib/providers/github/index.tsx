import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedEvent, Provider } from "../types";
import { fetchGithubActivity, fetchGithubProfile, type GithubProfile } from "./api";

const WINDOW_DAYS = 14;
const BADGE: Record<string, string> = { push: "⬆", pr: "⇄", issue: "!", star: "★", create: "+", fork: "⑂", release: "⚑", comment: "💬", review: "✓" };

export const github: Provider<GithubProfile> = {
  id: "github",
  name: "GitHub",
  accent: "#8250df",
  accountLabel: "GitHub username",
  accountPlaceholder: "e.g. torvalds",
  normalizeAccount(input) {
    const fromUrl = input.match(/github\.com\/([^/?#\s]+)/i)?.[1];
    return (fromUrl ?? input).trim().replace(/^@/, "").toLowerCase();
  },
  validateAccount(input) {
    const u = this.normalizeAccount(input);
    if (!u) return "Enter a username.";
    if (!/^[a-z0-9](?:[a-z0-9-]{0,38})$/.test(u)) return "That doesn't look like a GitHub username.";
    return null;
  },

  async fetchAccount(username) {
    try {
      const p = await fetchGithubProfile(username);
      if (!p) return { ok: false, error: "not_found", message: "No GitHub user with that username." };
      return {
        ok: true,
        identity: { username: p.login, displayName: p.name || p.login, avatarUrl: p.avatar, profileUrl: p.url, joinedAt: p.createdAt ?? undefined },
        highlights: [
          { label: "Repos", value: p.repos.toLocaleString("en-US") },
          { label: "Followers", value: p.followers.toLocaleString("en-US") },
        ],
        data: p,
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "GitHub couldn't be reached right now." };
    }
  },

  async fetchEvents(username): Promise<FeedEvent[]> {
    const since = Date.now() - WINDOW_DAYS * 86_400_000;
    return (await fetchGithubActivity(username))
      .filter((a) => a.at >= since)
      .map((a) => ({
        externalId: a.id,
        kind: a.kind,
        title: a.title,
        detail: a.detail,
        payload: { url: a.url, repo: a.repo, count: a.count },
        occurredAt: new Date(a.at).toISOString(),
      }));
  },

  renderEvent: (item) => {
    const url = typeof item.payload.url === "string" ? item.payload.url : undefined;
    return <EventBlock accent="#8250df" icon={BADGE[item.kind] ?? "•"} title={item.title} sub={item.detail} href={url} />;
  },

  renderSection: (data) => (
    <ul className="grid gap-2">
      {[["Public repos", data.repos.toLocaleString("en-US")], ["Followers", data.followers.toLocaleString("en-US")], ...(data.createdAt ? [["On GitHub since", String(new Date(data.createdAt * 1000).getFullYear())]] : [])].map(([k, v]) => (
        <li key={k} className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">{k}</span>
          <span className="font-semibold tabular-nums">{v}</span>
        </li>
      ))}
    </ul>
  ),
};
