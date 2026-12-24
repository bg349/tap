/** Where "Join in" actually goes: the page for what a friend is doing right now (the Roblox game, the track, the stream). Nothing is sent to them. */
const HOSTS = /(^|\.)(roblox\.com|last\.fm|twitch\.tv|steampowered\.com|steamcommunity\.com|spotify\.com|musicbrainz\.org|bandcamp\.com|soundcloud\.com|chess\.com|lichess\.org|letterboxd\.com|github\.com)$/;

export function joinLink(payload: Record<string, unknown> | null | undefined): string | null {
  const u = payload?.url;
  if (typeof u !== "string") return null;
  try {
    const url = new URL(u);
    return url.protocol === "https:" && HOSTS.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

const VERB: Record<string, string> = { roblox: "Play", steam: "Play", xbox: "Play", lastfm: "Listen", spotify: "Listen", listenbrainz: "Listen", twitch: "Watch" };

export function OpenLink({ href, source, name, tone = "brand" }: { href: string; source: string; name: string; tone?: "brand" | "soft" }) {
  const styles = tone === "brand"
    ? "bg-[var(--brand)] text-[var(--brand-ink)]"
    : "border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface-2)]";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open what ${name} is doing`}
      className={`inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-semibold transition ${styles}`}
    >
      {VERB[source] ?? "Open"} ↗
    </a>
  );
}
