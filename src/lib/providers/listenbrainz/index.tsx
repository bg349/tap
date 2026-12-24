import { PlayButton } from "@/components/player/PlayButton";
import { EventBlock } from "@/components/feed/EventBlock";
import { isLive } from "@/components/feed/activity";
import type { FeedEvent, Provider } from "../types";
import { eventsFromLb, fetchLbProfile, type LbProfile } from "./api";

const COLOR = "#eb743b";

export const listenbrainz: Provider<LbProfile> = {
  id: "listenbrainz",
  name: "ListenBrainz",
  accent: COLOR,
  accountLabel: "ListenBrainz username",
  accountPlaceholder: "e.g. rob",
  normalizeAccount(input) {
    const fromUrl = input.match(/listenbrainz\.org\/(?:user|profile)\/([^/?#]+)/i)?.[1];
    return decodeURIComponent(fromUrl ?? input).trim().replace(/^@/, "");
  },
  validateAccount(input) {
    const u = this.normalizeAccount(input);
    if (!u) return "Enter your username.";
    if (!/^[A-Za-z0-9_.\- ]{1,64}$/.test(u)) return "That doesn't look like a ListenBrainz username.";
    return null;
  },

  async fetchAccount(username) {
    try {
      const p = await fetchLbProfile(username);
      if (!p) return { ok: false, error: "not_found", message: "No ListenBrainz user with that name." };
      return {
        ok: true,
        identity: { username: p.username, displayName: p.username, profileUrl: p.url },
        highlights: [{ label: "listens", value: p.listenCount.toLocaleString("en-US") }],
        data: p,
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "ListenBrainz couldn't be reached right now." };
    }
  },

  async fetchEvents(username): Promise<FeedEvent[]> {
    const p = await fetchLbProfile(username);
    return p ? eventsFromLb(p.tracks) : [];
  },

  renderEvent(item) {
    const live = isLive("listenbrainz", item.kind, item.occurredAt, item.now);
    const p = item.payload as Record<string, string | null>;
    const repeat = typeof item.payload.repeat === "number" ? item.payload.repeat : null;
    return (
      <EventBlock
        accent={COLOR}
        art={p.imageUrl}
        icon="♪"
        live={live}
        eyebrow={live ? (repeat ? `Playing now · on repeat` : "Playing now") : repeat ? `On repeat · ${repeat} plays` : undefined}
        title={item.title}
        artTitle={[item.title, item.detail].filter(Boolean).join(" — ")}
        sub={[item.detail, p.album].filter(Boolean).join(" · ")}
        trailing={<PlayButton track={{ title: item.title ?? "", artist: item.detail ?? "", art: p.imageUrl ?? undefined, link: p.url ?? undefined }} size={40} />}
      />
    );
  },

  renderSection: (data) => (
    <ul className="grid gap-2">
      <li className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
        <span className="text-[var(--muted)]">Listens</span>
        <span className="font-semibold tabular-nums">{data.listenCount.toLocaleString("en-US")}</span>
      </li>
      {data.tracks.slice(0, 5).map((t, i) => (
        <li key={i} className="rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <div className="truncate font-medium">{t.title}</div>
          <div className="truncate text-[var(--muted)]">{t.artist}{t.nowPlaying ? " · playing now" : ""}</div>
        </li>
      ))}
    </ul>
  ),
};
