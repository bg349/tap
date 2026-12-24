import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedEvent, Provider } from "../types";
import { fetchAnilistActivity, fetchAnilistProfile, type AnilistProfile } from "./api";

const BLUE = "#02a9ff";

/** AniList is opt-in until its database support is installed (see supabase/migrations/*anilist*). */
// Off for good until Ben says otherwise: see SHELVED_SOURCES in ../shelved.ts (no environment setting can turn it on).
export const anilistEnabled = () => false;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const anilist: Provider<AnilistProfile> = {
  id: "anilist",
  name: "AniList",
  accent: BLUE,
  accountLabel: "AniList username",
  accountPlaceholder: "e.g. Josh",
  normalizeAccount(input) {
    const fromUrl = input.match(/anilist\.co\/user\/([^/?#]+)/i)?.[1];
    return decodeURIComponent(fromUrl ?? input).trim().replace(/^@/, "").toLowerCase();
  },
  validateAccount(input) {
    const u = this.normalizeAccount(input);
    if (!u) return "Enter a username.";
    if (!/^[a-z0-9_]{2,40}$/.test(u)) return "That doesn't look like an AniList username.";
    return null;
  },

  async fetchAccount(username) {
    try {
      const p = await fetchAnilistProfile(username);
      if (!p) return { ok: false, error: "not_found", message: "No AniList account with that username." };
      return {
        ok: true,
        identity: { username: p.username, displayName: p.username, avatarUrl: p.avatar ?? undefined, profileUrl: p.url, joinedAt: p.createdAt ?? undefined },
        highlights: [{ label: "Anime watched", value: String(p.animeCount) }],
        data: p,
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "AniList couldn't be reached right now." };
    }
  },

  async fetchEvents(username): Promise<FeedEvent[]> {
    const p = await fetchAnilistProfile(username);
    if (!p) return [];
    const acts = await fetchAnilistActivity(p.id);
    return acts.map((a) => ({
      externalId: `act:${a.id}`,
      kind: a.type === "MANGA" ? "manga" : "anime",
      title: a.progress ? `${cap(a.status)} ${a.progress} of ${a.title}` : `${cap(a.status)} ${a.title}`,
      payload: { media: a.title, status: a.status, progress: a.progress, type: a.type },
      occurredAt: new Date(a.createdAt * 1000).toISOString(),
    }));
  },

  renderEvent: (item) => <EventBlock accent={BLUE} icon={item.kind === "manga" ? "📖" : "📺"} title={item.title} sub={item.detail} />,

  renderSection: (data) => (
    <ul className="grid gap-2">
      {[
        ["Anime", `${data.animeCount.toLocaleString("en-US")}`],
        ["Episodes watched", data.episodes.toLocaleString("en-US")],
        ["Days watched", String(data.daysWatched)],
        ["Manga", data.mangaCount.toLocaleString("en-US")],
        ["Chapters read", data.chapters.toLocaleString("en-US")],
      ].map(([l, v]) => (
        <li key={l} className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">{l}</span>
          <span className="font-semibold tabular-nums">{v}</span>
        </li>
      ))}
    </ul>
  ),
};
