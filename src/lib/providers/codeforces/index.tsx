import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedEvent, Provider } from "../types";
import { fetchCfProfile, fetchCfSolves, type CfProfile } from "./api";

const BLUE = "#318ce7";
const WEEK = 7 * 86_400_000;

const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export const codeforces: Provider<CfProfile> = {
  id: "codeforces",
  name: "Codeforces",
  accent: BLUE,
  accountLabel: "Codeforces handle",
  accountPlaceholder: "e.g. tourist",
  normalizeAccount(input) {
    const fromUrl = input.match(/codeforces\.com\/profile\/([^/?#]+)/i)?.[1];
    // Handles are case-insensitive but displayed in their own case; keep what was typed.
    return decodeURIComponent(fromUrl ?? input).trim().replace(/^@/, "");
  },
  validateAccount(input) {
    const h = this.normalizeAccount(input);
    if (!h) return "Enter your handle.";
    if (!/^[A-Za-z0-9_.-]{2,24}$/.test(h)) return "That doesn't look like a Codeforces handle.";
    return null;
  },

  async fetchAccount(handle) {
    try {
      const p = await fetchCfProfile(handle);
      if (!p) return { ok: false, error: "not_found", message: "No Codeforces account with that handle." };
      return {
        ok: true,
        identity: { username: p.handle, displayName: p.handle, avatarUrl: p.avatar ?? undefined, profileUrl: p.url, joinedAt: p.createdAt ?? undefined },
        highlights: [{ label: "Rating", value: p.rating != null ? String(p.rating) : "Unrated" }],
        data: p,
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "Codeforces couldn't be reached right now." };
    }
  },

  async fetchEvents(handle): Promise<FeedEvent[]> {
    const solves = await fetchCfSolves(handle);
    const now = Date.now();
    return solves
      .filter((s) => now - s.createdAt * 1000 < WEEK)
      .map((s) => ({
        externalId: `solve:${s.id}`,
        kind: "solve",
        title: `Solved ${s.problem}`,
        detail: s.rating ? `Problem rated ${s.rating}` : undefined,
        payload: { url: s.url, rating: s.rating },
        occurredAt: new Date(s.createdAt * 1000).toISOString(),
      }));
  },

  renderEvent: (item) => <EventBlock accent={BLUE} icon="🧮" eyebrow="Codeforces" title={item.title} sub={item.detail} href={typeof item.payload.url === "string" ? item.payload.url : undefined} />,

  renderSection: (data) => (
    <ul className="grid gap-2">
      {[
        ["Rating", data.rating != null ? String(data.rating) : "Unrated"],
        ...(data.rank ? [["Rank", cap(data.rank)]] : []),
        ...(data.maxRating != null ? [["Peak rating", String(data.maxRating)]] : []),
      ].map(([l, v]) => (
        <li key={l} className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">{l}</span>
          <span className="font-semibold tabular-nums">{v}</span>
        </li>
      ))}
    </ul>
  ),
};
