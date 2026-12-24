// Preloaded into the app server (NODE_OPTIONS=--require): every request to one of the real services' websites is sent to the
// fake service on 127.0.0.1 instead (FAKE_HOSTS_PORT), as http://127.0.0.1:PORT/h/<real host>/<path>. The app code is untouched.
const port = process.env.FAKE_HOSTS_PORT;
if (port) {
  const HOSTS = new Set(["lichess.org", "letterboxd.com", "www.duolingo.com", "users.roblox.com", "thumbnails.roblox.com", "friends.roblox.com", "badges.roblox.com", "apis.roblox.com", "presence.roblox.com", "games.roblox.com", "www.youtube.com", "public.api.bsky.app", "mastodon.social", "api.listenbrainz.org", "musicbrainz.org"]);
  const real = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    try {
      const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const u = new URL(raw);
      if (u.protocol === "https:" && HOSTS.has(u.host)) {
        const to = `http://127.0.0.1:${port}/h/${u.host}${u.pathname}${u.search}`;
        return real(typeof input === "object" && !(input instanceof URL) ? new Request(to, input) : to, init);
      }
    } catch { /* fall through to the real fetch */ }
    return real(input, init);
  };
}
