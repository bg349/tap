import Link from "next/link";
import { ProviderIcon } from "@/components/ProviderIcon";
import { getProvider } from "@/lib/providers/registry";

export type LinkedApp = { source: string; external_username: string; unverified?: boolean };

/** Public profile URL for an account, only for services where the stored name maps safely to one. */
function externalUrl(source: string, name: string): string | null {
  const n = encodeURIComponent(name);
  switch (source) {
    case "chesscom": return `https://www.chess.com/member/${n}`;
    case "lichess": return `https://lichess.org/@/${n}`;
    case "lastfm": return `https://www.last.fm/user/${n}`;
    case "letterboxd": return `https://letterboxd.com/${n}/`;
    case "twitch": return `https://www.twitch.tv/${n}`;
    case "anilist": return `https://anilist.co/user/${n}`;
    case "youtube": return n.startsWith("%40") ? `https://www.youtube.com/${name}` : `https://www.youtube.com/channel/${n}`;
    case "listenbrainz": return `https://listenbrainz.org/user/${n}/`;
    case "mastodon": { const [u, h] = name.split("@"); return u && h ? `https://${encodeURIComponent(h)}/@${encodeURIComponent(u)}` : null; }
    case "bluesky": return `https://bsky.app/profile/${n}`;
    case "hackernews": return `https://news.ycombinator.com/user?id=${n}`;
    case "codeforces": return `https://codeforces.com/profile/${n}`;
    case "spotify": return `https://open.spotify.com/user/${n}`;
    case "hevy": return `https://hevy.com/user/${n}`;
    case "duolingo": return `https://www.duolingo.com/profile/${n}`;
    case "xbox": return `https://www.xbox.com/play/user/${n}`;
    case "steam": return /^\d{17}$/.test(name) ? `https://steamcommunity.com/profiles/${name}` : null;
    default: return null;
  }
}

export function LinkedApps({ apps, addMore = false }: { apps: LinkedApp[]; addMore?: boolean }) {
  const shown = apps.filter((a) => getProvider(a.source));
  if (shown.length === 0) return null;
  return (
    <section className="mt-6">
      <h2 className="eyebrow">Linked apps</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {shown.map((a) => {
          const url = externalUrl(a.source, a.external_username);
          const inner = (
            <>
              <ProviderIcon source={a.source} className="size-7" />
              <span className="min-w-0 leading-tight">
                <span className="block text-[11px] text-[var(--muted)]">{getProvider(a.source)!.name}{a.unverified ? " · Unverified" : ""}</span>
                <span className="block max-w-[10rem] truncate text-sm font-medium">{a.external_username.length > 17 && /^\d+$/.test(a.external_username) ? "Linked" : a.external_username}</span>
              </span>
            </>
          );
          const cls = "flex items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-1.5 pr-3.5 pl-1.5";
          return (
            <li key={a.source}>
              {url ? (
                <a href={url} target="_blank" rel="noopener noreferrer" className={`${cls} transition hover:border-[var(--muted)] active:scale-[0.98]`}>{inner}</a>
              ) : (
                <div className={cls}>{inner}</div>
              )}
            </li>
          );
        })}
        {addMore && shown.length < 3 && (
          <li>
            <Link href="/account" className="flex h-[2.75rem] items-center rounded-2xl border border-dashed border-[var(--border)] px-4 text-sm text-[var(--muted)] transition hover:border-[var(--muted)] hover:text-[var(--fg)]">
              + Add another app
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
