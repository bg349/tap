import { PlayButton } from "@/components/player/PlayButton";
import { EventBlock } from "@/components/feed/EventBlock";
import { isLive } from "@/components/feed/activity";
import type { Provider } from "../types";
import { fetchSpotifyEvents } from "./api";

const COLOR = "#1db954";
/** Spotify is switched on once its keys (SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET) are set. */
export const spotifyEnabled = () => Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);

export const spotify: Provider<{ name: string }> = {
  id: "spotify",
  name: "Spotify",
  accent: COLOR,
  accountLabel: "Spotify",
  accountPlaceholder: "",
  needsSecret: true,
  normalizeAccount: (i) => i.trim(),
  validateAccount: () => null,
  async fetchAccount(name) {
    return { ok: true, identity: { username: name, displayName: name, profileUrl: `https://open.spotify.com/user/${encodeURIComponent(name)}` }, highlights: [], data: { name } };
  },
  async fetchEvents(_account, ctx) {
    if (!ctx?.secret) throw new Error("no Spotify token stored");
    return fetchSpotifyEvents(ctx.secret);
  },
  renderEvent(item) {
    const live = isLive("spotify", item.kind, item.occurredAt, item.now);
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
  renderSection: (data) => <p className="text-sm text-[var(--muted)]">Live from Spotify for <span className="font-medium">{data.name}</span>.</p>,
};
