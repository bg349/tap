// Fake versions of the websites Tap reads to find a proof code. Each one serves the page shape the real one does, with a profile
// text box (the "bio") that a test edits, a "nobody…" account that does not exist, and a switch that makes it answer 429.
import { createServer } from "node:http";
import { createHash } from "node:crypto";

export const oauth = { calls: [], challenge: "" };

export const CODE = "TAP-ABCD-1234";
const apps = new Map(); // app -> { bio, limit }
const st = (app) => { if (!apps.has(app)) apps.set(app, { bio: "hello", limit: false }); return apps.get(app); };
const exists = (n) => !/nobody/i.test(decodeURIComponent(n));
const json = (res, code, body, h = {}) => { res.writeHead(code, { "content-type": "application/json", ...h }); res.end(JSON.stringify(body)); };
const html = (res, code, body, type = "text/html") => { res.writeHead(code, { "content-type": type }); res.end(body); };
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function startFakeServices(port) {
  const server = createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    if (u.pathname === "/__app") { // /__app?app=lichess&bio=...&limit=1
      const s = st(u.searchParams.get("app"));
      if (u.searchParams.has("bio")) s.bio = u.searchParams.get("bio");
      if (u.searchParams.has("limit")) s.limit = u.searchParams.get("limit") === "1";
      res.end("ok"); return;
    }
    if (u.pathname === "/__oauth") { // ?challenge=... sets the PKCE challenge the next token call must match; ?reset=1 clears the log
      if (u.searchParams.has("challenge")) oauth.challenge = u.searchParams.get("challenge");
      if (u.searchParams.has("reset")) oauth.calls.length = 0;
      return json(res, 200, oauth.calls);
    }
    const m = u.pathname.match(/^\/h\/([^/]+)(\/.*)?$/);
    if (!m) { res.statusCode = 404; res.end(); return; }
    const [, host, path = "/"] = m;
    let body = ""; for await (const c of req) body += c;
    const limited = (app) => { if (st(app).limit) { json(res, 429, { error: "slow down" }, { "retry-after": "3" }); return true; } return false; };
    let r;
    // --- "Sign in with" (OAuth) fakes: they record what Tap sent so a test can check it. GET /h/__log returns the calls. ---
    if (host === "lichess.org" && path === "/api/token" && req.method === "POST") {
      const f = new URLSearchParams(body); oauth.calls.push({ at: "lichess token", form: Object.fromEntries(f) });
      const want = oauth.challenge, got = createHash("sha256").update(f.get("code_verifier") ?? "").digest("base64url");
      if (f.get("code") !== "good-code" || (want && want !== got)) return json(res, 400, { error: "invalid_grant" });
      return json(res, 200, { token_type: "Bearer", access_token: "lip_secret_token", expires_in: 3600 });
    }
    if (host === "lichess.org" && path === "/api/token" && req.method === "DELETE") { oauth.calls.push({ at: "lichess revoke", auth: req.headers.authorization }); res.statusCode = 204; res.end(); return; }
    if (host === "lichess.org" && path === "/api/account") {
      oauth.calls.push({ at: "lichess account", auth: req.headers.authorization });
      if (req.headers.authorization !== "Bearer lip_secret_token") return json(res, 401, {});
      return json(res, 200, { id: "ada_li", username: "Ada_Li" });
    }
    if (host === "mastodon.social" && path === "/api/v1/apps" && req.method === "POST") { oauth.calls.push({ at: "mastodon app", body: JSON.parse(body) }); return json(res, 200, { client_id: "cid", client_secret: "csecret" }); }
    if (host === "mastodon.social" && path === "/oauth/token" && req.method === "POST") {
      const b = JSON.parse(body); oauth.calls.push({ at: "mastodon token", body: b });
      const got = createHash("sha256").update(b.code_verifier ?? "").digest("base64url");
      if (b.code !== "good-code" || b.client_secret !== "csecret" || (oauth.challenge && oauth.challenge !== got)) return json(res, 400, { error: "invalid_grant" });
      return json(res, 200, { access_token: "masto_secret_token", token_type: "Bearer", scope: "read:accounts" });
    }
    if (host === "mastodon.social" && path === "/api/v1/accounts/verify_credentials") {
      oauth.calls.push({ at: "mastodon verify", auth: req.headers.authorization });
      if (req.headers.authorization !== "Bearer masto_secret_token") return json(res, 401, {});
      return json(res, 200, { username: "ada", acct: "ada" });
    }
    if (host === "mastodon.social" && path === "/oauth/revoke") { oauth.calls.push({ at: "mastodon revoke", body: JSON.parse(body) }); return json(res, 200, {}); }
    if (host === "lichess.org" && (r = path.match(/^\/api\/user\/([^/]+)$/))) {
      if (limited("lichess")) return;
      if (!exists(r[1])) return json(res, 404, {});
      return json(res, 200, { id: r[1], username: r[1], perfs: {}, count: { all: 0 }, createdAt: 1, profile: { bio: st("lichess").bio } });
    }
    if (host === "letterboxd.com" && (r = path.match(/^\/([^/]+)\/rss\/$/))) {
      if (limited("letterboxd")) return;
      if (!exists(r[1])) return html(res, 404, "", "text/plain");
      return html(res, 200, `<?xml version="1.0"?><rss version="2.0"><channel><title>Letterboxd - ${r[1]}</title><!-- review: ${esc(st("letterboxd").bio)} --></channel></rss>`, "application/rss+xml");
    }
    if (host === "www.duolingo.com" && path.startsWith("/2017-06-30/users")) {
      if (limited("duolingo")) return;
      const name = u.searchParams.get("username") ?? "";
      return json(res, 200, { users: exists(name) ? [{ username: name, name: name, bio: st("duolingo").bio }] : [] });
    }
    if (host === "users.roblox.com" && path === "/v1/usernames/users") {
      if (limited("roblox")) return;
      const n = JSON.parse(body || "{}").usernames?.[0] ?? "";
      return json(res, 200, { data: exists(n) ? [{ id: 7, name: n }] : [] });
    }
    if (host === "users.roblox.com" && path === "/v1/users/7") {
      if (limited("roblox")) return;
      return json(res, 200, { name: "ada_rb", displayName: "ada", description: st("roblox").bio, created: "2020-01-01T00:00:00Z" });
    }
    if (host.endsWith(".roblox.com")) return json(res, 404, {});
    if (host === "www.youtube.com" && (r = path.match(/^\/@([^/]+)$/))) {
      if (limited("youtube")) return;
      if (!exists(r[1])) return html(res, 404, "");
      return html(res, 200, `<html><head><link rel="canonical" href="https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv"><meta property="og:title" content="${r[1]}"><meta property="og:description" content="${esc(st("youtube").bio)}"><meta property="og:image" content="https://i.ytimg.com/x.jpg"></head><body></body></html>`);
    }
    if (host === "public.api.bsky.app" && path === "/xrpc/app.bsky.actor.getProfile") {
      if (limited("bluesky")) return;
      const a = u.searchParams.get("actor") ?? "";
      return exists(a) ? json(res, 200, { handle: a, displayName: a, description: st("bluesky").bio }) : json(res, 400, { error: "InvalidRequest" });
    }
    if (host === "mastodon.social" && path === "/api/v1/accounts/lookup") {
      if (limited("mastodon")) return;
      const a = u.searchParams.get("acct") ?? "";
      return exists(a) ? json(res, 200, { id: "1", username: a, display_name: a, note: `<p>${esc(st("mastodon").bio)}</p>`, url: `https://mastodon.social/@${a}`, created_at: "2020-01-01T00:00:00Z" }) : json(res, 404, {});
    }
    if (host === "api.listenbrainz.org" && (r = path.match(/^\/1\/user\/([^/]+)\/(listen-count|listens|playing-now)$/))) {
      if (limited("listenbrainz")) return;
      if (!exists(r[1])) return json(res, 404, {});
      return json(res, 200, { payload: r[2] === "listen-count" ? { count: 1 } : { listens: [] } });
    }
    if (host === "musicbrainz.org" && (r = path.match(/^\/user\/([^/]+)$/))) {
      if (limited("listenbrainz")) return;
      if (!exists(r[1])) return html(res, 404, "");
      return html(res, 200, `<html><body><h1>${r[1]}</h1><div class="bio">${esc(st("listenbrainz").bio)}</div></body></html>`);
    }
    json(res, 404, { error: "not faked", host, path });
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}
