// A tiny in-memory stand-in for Supabase (GoTrue + PostgREST + a few RPCs) used ONLY by the
// browser smoke checks (npm run check). It never talks to the real database.
import http from "node:http";

const DAY = 86400_000;
const iso = (ms) => new Date(ms).toISOString();

export const NEWBIE = { id: "00000000-0000-4000-8000-0000000000b1", handle: "nova", name: "Nova Quinn", email: "nova@example.test" };
export const ME = { id: "00000000-0000-4000-8000-000000000001", handle: "ada", name: "Ada Lovelace", email: "ada@example.test" };
const P = (n, handle, name) => ({
  id: `00000000-0000-4000-8000-00000000000${n}`, handle, display_name: name, avatar_url: null, bio: `${name} here`,
  onboarded: true, hide_from_leaderboards: false, tapcap_days: null, sharing_paused: false, created_at: iso(Date.now() - 30 * DAY),
});

// TAP_MOCK_BIG=1 (screenshots only): five friends with ties, a one-app one-tap friend and a heavy single-app listener.
const BIG = process.env.TAP_MOCK_BIG === "1";

function seed(now = Date.now()) {
  const people = [
    { ...P(1, "ada", "Ada Lovelace"), id: ME.id },
    P(2, "bob", "Bob Stone"), P(3, "cam", "Cam Reyes"), P(4, "dee", "Dee Park"), P(5, "eve", "Eve Hollis"), P(6, "fay", "Fay Ito"),
    { ...P(7, "nova", "Nova Quinn"), id: NEWBIE.id }, // a brand-new account: no apps, no friends
    ...(BIG ? [P(8, "gus", "Gus Mora"), P(9, "hal", "Hal Vance")] : []),
  ];
  const id = (n) => people[n - 1].id;
  const item = (n, user, source, kind, title, detail, minsAgo, payload = {}) => ({
    id: `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`, user_id: id(user), source, kind, title, detail, payload,
    occurred_at: iso(now - minsAgo * 60_000),
  });
  const items = [
    item(1, 2, "listenbrainz", "track", "Midnight City", "M83", 12, { artist: "M83", album: "Hurry Up, We're Dreaming" }),
    item(2, 2, "listenbrainz", "track", "Reunion", "M83", 20, { artist: "M83" }),
    item(3, 3, "chesscom", "game", "Won vs rival99", "Rapid · 10 min", 45, { outcome: "win", result: "resigned", timeClass: "rapid", rating: 1204, delta: 9, opponent: "rival99", opponentRating: 1352, color: "white", opening: "Sicilian Defense", board: "r4rk1/pp3ppp/2n1b3/q1pp4/3P4/2P1PN2/PP1NBPPP/R2Q1RK1" }),
    item(4, 3, "chesscom", "game", "Lost vs kasp", "Blitz · 3 min", 70, { outcome: "loss", result: "timeout", timeClass: "blitz", rating: 1180, delta: -7, opponent: "kasp", opponentRating: 1420, color: "black", opening: "Italian Game", board: "8/5pk1/6p1/3P4/4K3/8/6P1/8" }),
    item(5, 4, "steam", "played", "Hades II", "1h 20m this week", 95, { game: "Hades II" }),
    item(6, 1, "listenbrainz", "track", "Teardrop", "Massive Attack", 130, { artist: "Massive Attack" }),
    item(7, 1, "lichess", "game", "Won vs nova", "Bullet", 600, { outcome: "win", result: "checkmated", timeClass: "bullet", rating: 1511, delta: 6, opponent: "nova", opponentRating: 1498, color: "white" }),
    item(8, 3, "letterboxd", "film", "Past Lives", "Watched · ★★★★½", 800, {}),
    item(9, 4, "duolingo", "milestone", "7 day streak", "Spanish", 1500, {}),
  ];
  const extraConns = [];
  const extraFriends = [];
  if (BIG) {
    const H = 60;
    const add = (n, user, source, kind, title, detail, minsAgo, payload = {}) => items.push(item(n, user, source, kind, title, detail, minsAgo, payload));
    let k = 100;
    // Bob: songs on three days. Cam: chess on two days. Dee: two days of Steam/Duolingo. Gus: 30 songs in one day plus one more day.
    for (const d of [0, 1, 2]) add(k++, 2, "listenbrainz", "track", "Song", "Artist", 30 + d * 24 * H, { artist: "Artist", track: `Song ${d}` });
    for (const d of [0, 3]) add(k++, 3, "chesscom", "game", "Won", "Rapid", 50 + d * 24 * H, { outcome: "win", timeClass: "rapid", rating: 1200, delta: 8 });
    for (const d of [1, 2]) add(k++, 4, "duolingo", "milestone", "Streak", "Spanish", 20 + d * 24 * H, { streak: 7 + d });
    for (let i = 0; i < 30; i++) add(k++, 8, "listenbrainz", "track", "Song", "Same Band", 10 + i, { artist: "Same Band", track: `Track ${i}` });
    add(k++, 8, "listenbrainz", "track", "Song", "Same Band", 10 + 2 * 24 * H, { artist: "Same Band", track: "Old" });
    add(k++, 6, "letterboxd", "film", "Heat", "Watched · ★★★★", 90, {});
    for (const [n, source] of [[2, "listenbrainz"], [3, "chesscom"], [4, "duolingo"], [8, "listenbrainz"], [6, "letterboxd"]]) {
      extraConns.push({ id: `bx${n}${source}`, user_id: id(n), source, external_username: `u${n}`, audience: "friends", paused: false, verified_at: iso(now - DAY), created_at: iso(now - 9 * DAY), fail_count: 0 });
    }
    for (const [i, n] of [[5, 6], [6, 8], [7, 9]]) extraFriends.push({ id: `fb${i}`, requester: id(1), addressee: id(n), status: "accepted", created_at: iso(now - 6 * DAY) });
  }
  return {
    people,
    profiles: people,
    items,
    connections: [
      ...extraConns,
      { id: "c1", user_id: id(1), source: "listenbrainz", external_username: "ada", audience: "friends", paused: false, verified_at: iso(now - DAY), created_at: iso(now - 5 * DAY), last_synced_at: iso(now - 600_000), fail_count: 0 },
      { id: "c2", user_id: id(1), source: "lichess", external_username: "ada_l", audience: "friends", paused: false, verified_at: iso(now - DAY), created_at: iso(now - 5 * DAY), last_synced_at: iso(now - 600_000), fail_count: 0 },
      { id: "c3", user_id: id(2), source: "listenbrainz", external_username: "bob", audience: "friends", paused: false, verified_at: iso(now - DAY), created_at: iso(now - 9 * DAY), fail_count: 0 },
      // Friends' apps that the seeded activity comes from (items are visible only through a shared connection, like the real rules).
      ...[[3, "chesscom", "cam_chess"], [3, "letterboxd", "cam_lb"], [4, "steam", "dee_steam"], [4, "duolingo", "dee_duo"]].map(([n, source, name], i) => (
        { id: `cx${i}`, user_id: id(n), source, external_username: name, audience: "friends", paused: false, verified_at: iso(now - DAY), created_at: iso(now - 9 * DAY), fail_count: 0 })),
    ],
    friendships: [
      ...extraFriends,
      { id: "f1", requester: id(1), addressee: id(2), status: "accepted", created_at: iso(now - 9 * DAY) },
      { id: "f2", requester: id(3), addressee: id(1), status: "accepted", created_at: iso(now - 8 * DAY) },
      { id: "f3", requester: id(1), addressee: id(4), status: "accepted", created_at: iso(now - 7 * DAY) },
      { id: "f4", requester: id(5), addressee: id(1), status: "pending", created_at: iso(now - 3600_000) },
    ],
    reactions: [{ id: "r1", item_id: items[0].id, user_id: id(1), emoji: "🔥", created_at: iso(now - 600_000) }],
    comments: [{ id: "m1", item_id: items[2].id, user_id: id(1), body: "Nice win!", created_at: iso(now - 1200_000) }],
    notifications: [
      { id: "n1", user_id: id(1), type: "friend_request", actor_id: id(5), friendship_id: "f4", item_id: null, emoji: null, detail: null, read_at: null, created_at: iso(now - 3600_000) },
      { id: "n2", user_id: id(1), type: "reaction", actor_id: id(2), friendship_id: null, item_id: items[5].id, emoji: "🔥", detail: "Teardrop", read_at: null, created_at: iso(now - 7200_000) },
    ],
    friend_groups: [{ id: "g1", owner_id: id(1), name: "Weekend crew", created_at: iso(now - 2 * DAY), friend_group_members: [] }],
    friend_group_members: [{ group_id: "g1", friend_id: id(2) }, { group_id: "g1", friend_id: id(3) }],
    push_prefs: [{ user_id: id(1), friend_request: true, friend_accepted: true, reaction: true, comment: true, join_in: true, tapcap: true, tapcap_hour: 20, quiet_start: null, quiet_end: null }],
    mutes: [], blocks: [], reports: [], push_subscriptions: [], item_captions: [], private_windows: [], close_friends: [], circle_invites: [],
  };
}

// "Legacy" mode imitates the live database before Ben runs the pending SQL files: those columns
// and functions do not exist yet, and the app has to cope.
const MISSING_COLS = { profiles: ["hide_from_leaderboards", "tapcap_days"], connections: ["unproven"] };
const MISSING_RPCS = ["tapcap_items", "unverified_sources", "provider_block", "provider_blocked", "admin_funnel", "admin_reports", "begin_proof", "claim_account", "people_you_may_know_v2"];
const state = { fail: new Set(), legacy: false, now: Date.now(), db: seed(), log: [], unknown: new Set(), seq: 100 };
export const resetDb = (now, legacy = false) => { state.fail = new Set(); state.legacy = legacy; state.now = now ?? Date.now(); state.db = seed(state.now); state.log = []; state.unknown = new Set(); };

// ---- PostgREST filter handling -------------------------------------------------------------
const num = (v) => (v !== "" && !isNaN(Number(v)) ? Number(v) : v);
const cmp = (a, b) => {
  const x = typeof a === "string" && isNaN(Number(a)) ? a : num(a), y = typeof b === "string" && isNaN(Number(b)) ? b : num(b);
  return x < y ? -1 : x > y ? 1 : 0;
};
function splitTop(s) {
  const out = []; let d = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") d++; if (ch === ")") d--;
    if (ch === "," && d === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
function unq(s) { return s.replace(/^"|"$/g, ""); }
function test(row, col, expr) {
  let neg = false, e = expr;
  if (e.startsWith("not.")) { neg = true; e = e.slice(4); }
  const dot = e.indexOf("."); const op = e.slice(0, dot), val = e.slice(dot + 1);
  const v = row[col]; let r;
  switch (op) {
    case "eq": r = v != null && String(v) === val; break;
    case "neq": r = v == null || String(v) !== val; break;
    case "gt": r = v != null && cmp(v, val) > 0; break;
    case "gte": r = v != null && cmp(v, val) >= 0; break;
    case "lt": r = v != null && cmp(v, val) < 0; break;
    case "lte": r = v != null && cmp(v, val) <= 0; break;
    case "is": r = val === "null" ? v == null : val === "true" ? v === true : val === "false" ? v === false : false; break;
    case "in": r = splitTop(val.slice(1, -1)).map(unq).includes(String(v)); break;
    case "ilike": case "like": { const re = new RegExp("^" + val.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/\*/g, ".*") + "$", op === "ilike" ? "i" : ""); r = re.test(String(v ?? "")); break; }
    case "cs": r = Array.isArray(v) && val.slice(1, -1).split(",").every((x) => v.includes(unq(x))); break;
    default: r = true;
  }
  return neg ? !r : r;
}
function orMatch(row, body) {
  return splitTop(body).some((part) => {
    if (part.startsWith("and(")) return splitTop(part.slice(4, -1)).every((p) => orMatch(row, p));
    const i = part.indexOf("."); return test(row, part.slice(0, i), part.slice(i + 1));
  });
}
function applyFilters(rows, params) {
  let out = rows;
  for (const [k, v] of params) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
    if (k === "or") { out = out.filter((r) => orMatch(r, v.slice(1, -1))); continue; }
    if (k === "and") { out = out.filter((r) => splitTop(v.slice(1, -1)).every((p) => orMatch(r, p))); continue; }
    out = out.filter((r) => test(r, k, v));
  }
  return out;
}
function embed(table, rows, select) {
  const m = [...select.matchAll(/([a-z_]+)(?:!([a-z_]+))?\(([^)]*)\)/g)];
  if (!m.length) return rows;
  return rows.map((r) => {
    const o = { ...r };
    for (const [, name, , cols] of m) {
      const want = cols.split(",").map((c) => c.trim()).filter(Boolean);
      const pick = (x) => (want.length && want[0] !== "*" ? Object.fromEntries(want.map((c) => [c, x[c]])) : x);
      if (name === "profiles") { const p = state.db.profiles.find((p) => p.id === (r.user_id ?? r.actor_id ?? r.owner_id)); o[name] = p ? pick(p) : null; }
      else if (state.db[name]) o[name] = state.db[name].filter((c) => c.group_id === r.id || c[`${table.replace(/s$/, "")}_id`] === r.id).map(pick);
    }
    return o;
  });
}
function project(rows, select) {
  if (!select || select === "*" || /^\*/.test(select.trim()) && !/\(/.test(select)) return rows;
  const cols = splitTop(select.replace(/[a-z_]+(!\w+)?\([^)]*\)/g, "")).map((c) => c.trim().split(":").pop().trim().split(" ")[0]).filter(Boolean);
  if (cols.includes("*")) return rows;
  return rows.map((r) => {
    const o = {};
    for (const c of cols) if (c in r) o[c] = r[c];
    for (const k of Object.keys(r)) if (select.includes(k + "(") || select.includes(k + "!")) o[k] = r[k];
    return o;
  });
}

// ---- RPCs ----------------------------------------------------------------------------------
const rpcs = {
  blocked_either: () => false,
  tapcap_items: (b) => state.db.items.filter((i) => i.user_id === b.p_user && i.occurred_at >= b.p_since).sort((a, c) => (a.occurred_at < c.occurred_at ? 1 : -1)),
  tapcap_numbers: () => [],
  set_my_tz: () => null,
  push_public_key: () => null,
  push_vapid: () => null,
  play_context: () => [],
  invite_preview: (b) => (b.p_handle === "nova" ? [{ handle: "nova", display_name: "Nova Quinn", avatar_url: null }] : null),
  circle_invite_preview: (b) => (b.p_handle === "nova" ? [{ handle: "nova", display_name: "Nova Quinn", avatar_url: null }] : null),
  unverified_sources: () => [],
  stale_syncs: () => [],
  people_you_may_know: () => [],
  search_people: (b) => {
    const q = String(b.p_q ?? "").toLowerCase();
    return state.db.profiles.filter((p) => p.id !== state.who && (p.handle.includes(q) || p.display_name.toLowerCase().includes(q))).slice(0, b.max_rows ?? 20);
  },
  // Same rule as the real function: own apps, or a friend's verified, unpaused apps shared with friends.
  profile_linked_apps: (b) => {
    const uid = state.who;
    const friends = state.db.friendships.some((f) => f.status === "accepted" && ((f.requester === uid && f.addressee === b.p_user) || (f.addressee === uid && f.requester === b.p_user)));
    return state.db.connections
      .filter((c) => c.user_id === b.p_user && c.verified_at && !c.paused && (b.p_user === uid || (friends && c.audience === "friends")))
      .map((c) => ({ source: c.source, external_username: c.external_username }));
  },
  provider_blocked: () => false,
  admin_stats: () => ({}),
  admin_stats_more: () => ({}),
  admin_funnel: () => ({}),
  admin_reports: () => [],
  mute_user: () => null,
  block_user: () => null,
  circle_invite_create: () => "mock-token",
  // Like the real function: (re)start a claim for the signed-in person, one pending row per app, code valid 30 minutes.
  start_verification: (b) => {
    const code = "TAP-MOCK-1234".replace("MOCK", "ABCD");
    const row = { user_id: state.who, source: b.p_source, external_username: String(b.p_account).toLowerCase(), audience: "only-me", paused: false, verified_at: null, verify_code: code, verify_expires_at: iso(state.now + 30 * 60_000), created_at: iso(state.now), fail_count: 0 };
    const at = state.db.connections.findIndex((c) => c.user_id === state.who && c.source === b.p_source);
    if (at >= 0) { if (state.db.connections[at].verified_at && state.db.connections[at].external_username === row.external_username) return null; Object.assign(state.db.connections[at], row); } else state.db.connections.push({ id: `cv${state.db.connections.length}`, ...row });
    return code;
  },
  finish_verification: (b) => {
    const c = state.db.connections.find((x) => x.user_id === b.p_user && x.source === b.p_source);
    if (!c || c.verify_code !== b.p_code || Date.parse(c.verify_expires_at) < state.now) return "expired";
    Object.assign(c, { verified_at: iso(state.now), verify_code: null, verify_expires_at: null });
    return "ok";
  },
  delete_my_account: () => null,
};

// ---- HTTP ----------------------------------------------------------------------------------
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const fakeJwt = (sub = ME.id) => `${b64u({ alg: "none", typ: "JWT" })}.${b64u({ sub, role: "authenticated", aud: "authenticated", exp: 4102444800 })}.x`;
const authUser = (id = ME.id, email = ME.email) => ({
  id, aud: "authenticated", role: "authenticated", email, email_confirmed_at: iso(Date.now() - DAY), app_metadata: { provider: "email" },
  user_metadata: {}, created_at: iso(Date.now() - 30 * DAY),
});
export const session = (id = ME.id, email = ME.email) => ({ access_token: fakeJwt(id), token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "mock-refresh", user: authUser(id, email) });
/** The cookie name/value pair @supabase/ssr reads for a mock on 127.0.0.1. */
export const sessionCookie = (who = ME) => ({ name: `sb-127-auth-token`, value: "base64-" + Buffer.from(JSON.stringify(session(who.id, who.email))).toString("base64url") });
const SIGNED_UP = { id: "00000000-0000-4000-8000-0000000000aa", handle: "temp_aa", name: "", email: "new@example.test" };
const whoIs = (req) => { try { const sub = JSON.parse(Buffer.from((req.headers.authorization ?? "").split(".")[1], "base64url").toString()).sub; return sub === NEWBIE.id ? NEWBIE : sub === SIGNED_UP.id ? SIGNED_UP : ME; } catch { return ME; } };

function send(res, status, body, extra = {}) {
  res.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "Content-Range", ...extra });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

async function rest(req, res, url, bodyText) {
  const table = url.pathname.replace("/rest/v1/", "");
  if (state.fail.has(`table:${table}`) && req.method === "GET") return send(res, 500, { code: "XX000", message: "mock failure" });
  if (state.fail.has(`write:${table}`) && req.method !== "GET" && req.method !== "HEAD") return send(res, 400, table === "comments" ? { code: "P0001", message: "Slow down: too many comments, try again in a minute." } : { code: "XX000", message: "mock failure" });
  const params = [...url.searchParams];
  const select = url.searchParams.get("select") ?? "*";
  const accept = req.headers.accept ?? "";
  const prefer = req.headers.prefer ?? "";
  const body = bodyText ? JSON.parse(bodyText) : undefined;
  if (state.legacy && MISSING_COLS[table]) {
    const used = `${url.search} ${bodyText}`;
    const col = MISSING_COLS[table].find((c) => new RegExp(`\\b${c}\\b`).test(decodeURIComponent(used)));
    if (col) return send(res, 400, { code: "42703", message: `column ${table}.${col} does not exist`, details: null, hint: null });
  }
  if (!state.db[table]) { state.unknown.add(`table ${table}`); state.db[table] = []; }
  // A small stand-in for row-level security: people only see their own requests, notifications,
  // circles and settings, and activity from themselves and accepted friends.
  const uid = whoIs(req).id;
  const friendIds = new Set(state.db.friendships.filter((f) => f.status === "accepted" && (f.requester === uid || f.addressee === uid)).map((f) => (f.requester === uid ? f.addressee : f.requester)));
  const visible = {
    friendships: (r) => r.requester === uid || r.addressee === uid,
    notifications: (r) => r.user_id === uid, push_prefs: (r) => r.user_id === uid, push_subscriptions: (r) => r.user_id === uid,
    friend_groups: (r) => r.owner_id === uid, mutes: (r) => r.user_id === uid || r.muter === uid, blocks: (r) => r.blocker === uid || r.user_id === uid,
    // Friends see an item only if that app is verified, unpaused and shared with friends (like can_view_item).
    items: (r) => r.user_id === uid || (friendIds.has(r.user_id) && state.db.connections.some((c) => c.user_id === r.user_id && c.source === r.source && c.verified_at && !c.paused && c.audience === "friends")),
  }[table];
  const all = visible ? state.db[table].filter(visible) : state.db[table];
  const base = state.db[table];
  let rows;
  if (req.method === "GET" || req.method === "HEAD") {
    rows = applyFilters(all, params);
    const ord = url.searchParams.get("order");
    if (ord) for (const o of ord.split(",").reverse()) { const [c, d] = o.split("."); rows = [...rows].sort((a, b) => (cmp(a[c] ?? "", b[c] ?? "")) * (d === "desc" ? -1 : 1)); }
    const total = rows.length;
    const range = req.headers.range ? req.headers.range.split("-").map(Number) : null;
    if (range) rows = rows.slice(range[0], range[1] + 1);
    const lim = url.searchParams.get("limit"); if (lim) rows = rows.slice(0, Number(lim));
    rows = project(embed(table, rows, select), select);
    const headers = { "content-range": `0-${Math.max(0, rows.length - 1)}/${/count=/.test(prefer) ? total : "*"}` };
    if (req.method === "HEAD") return send(res, 200, undefined, headers);
    if (accept.includes("vnd.pgrst.object")) {
      if (rows.length !== 1) return send(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${rows.length} rows` });
      return send(res, 200, rows[0], headers);
    }
    return send(res, 200, rows, headers);
  }
  const incoming = Array.isArray(body) ? body : [body];
  if (req.method === "POST") {
    const conflict = (url.searchParams.get("on_conflict") ?? "").split(",").filter(Boolean);
    const out = [];
    for (const r of incoming) {
      const key = conflict.length ? conflict : r.id ? ["id"] : [];
      const dup = key.length && key.every((k) => k in r) ? base.find((x) => key.every((k) => String(x[k]) === String(r[k]))) : null;
      if (dup) { if (/merge-duplicates/.test(prefer)) { Object.assign(dup, r); out.push(dup); } else if (/ignore-duplicates/.test(prefer)) continue; else return send(res, 409, { code: "23505", message: "duplicate key value" }); }
      else { const row = { id: `m${++state.seq}`, created_at: iso(Date.now()), ...r }; base.push(row); out.push(row); }
    }
    return /return=representation/.test(prefer) ? send(res, 201, accept.includes("vnd.pgrst.object") ? out[0] : out) : send(res, 201);
  }
  if (req.method === "PATCH") {
    rows = applyFilters(all, params); rows.forEach((r) => Object.assign(r, body));
    return /return=representation/.test(prefer) ? send(res, 200, accept.includes("vnd.pgrst.object") ? rows[0] : rows) : send(res, 204);
  }
  if (req.method === "DELETE") {
    rows = applyFilters(all, params); state.db[table] = base.filter((r) => !rows.includes(r));
    return /return=representation/.test(prefer) ? send(res, 200, rows) : send(res, 204);
  }
  send(res, 405, { message: "unsupported" });
}

export function startMock(port = 54321) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    if (req.method === "OPTIONS") return send(res, 204);
    let bodyText = ""; for await (const c of req) bodyText += c;
    try {
      if (url.pathname === "/__reset") { resetDb(Number(url.searchParams.get("now")) || undefined, url.searchParams.get("legacy") === "1"); return send(res, 200, { ok: true }); }
      // /__fail?table=friendships or ?rpc=unverified_sources makes reads of that thing return a server error.
      // /__drop?source=lichess removes the signed-in test person's link to that app, so a test can start it from nothing.
      if (url.pathname === "/__drop") { state.db.connections = state.db.connections.filter((c) => !(c.user_id === ME.id && c.source === url.searchParams.get("source"))); return send(res, 200, { ok: true }); }
      // /__expire makes every pending code time out (a person coming back hours later).
      if (url.pathname === "/__expire") { for (const c of state.db.connections) if (c.verify_code) c.verify_expires_at = iso(Date.now() - 3600_000); return send(res, 200, { ok: true }); }
      if (url.pathname === "/__fail") { if (url.searchParams.get("clear")) state.fail.clear(); for (const k of ["table", "rpc", "write"]) { const v = url.searchParams.get(k); if (v) state.fail.add(`${k}:${v}`); } return send(res, 200, { ok: true }); }
      // /__seed (POST {table: [rows]}) appends rows, for screenshot scripts.
      if (url.pathname === "/__seed") { const add = JSON.parse(bodyText || "{}"); for (const [t, rows] of Object.entries(add)) state.db[t] = [...(state.db[t] ?? []), ...rows]; return send(res, 200, { ok: true }); }
      if (url.pathname === "/__state") return send(res, 200, { db: state.db, unknown: [...state.unknown], log: state.log.slice(-200) });
      const p = url.pathname;
      state.log.push(`${req.method} ${p}${url.search.slice(0, 120)}`);
      if (p === "/auth/v1/user") { const w = whoIs(req); return send(res, 200, authUser(w.id, w.email)); }
      if (p === "/auth/v1/settings") return send(res, 200, { external: { google: false, apple: false, email: true }, disable_signup: false, mailer_autoconfirm: true });
      if (p === "/auth/v1/token" || p === "/auth/v1/verify") return send(res, 200, session());
      if (p === "/auth/v1/signup") {
        // A genuinely new person: their profile exists but onboarding is not finished.
        if (!state.db.profiles.some((x) => x.id === SIGNED_UP.id)) state.db.profiles.push({ ...P(9, "temp_aa", "New"), id: SIGNED_UP.id, onboarded: false });
        return send(res, 200, session(SIGNED_UP.id, SIGNED_UP.email));
      }
      if (p === "/auth/v1/logout" || p === "/auth/v1/recover" || p === "/auth/v1/resend") return send(res, 200, {});
      if (p.startsWith("/rest/v1/rpc/")) {
        const name = p.slice("/rest/v1/rpc/".length);
        state.who = whoIs(req).id;
        let args = {}; try { args = bodyText ? JSON.parse(bodyText) : {}; } catch { /* ignore */ }
        if (state.fail.has(`rpc:${name}`)) return send(res, 500, { code: "XX000", message: "mock failure" });
        if (state.legacy && MISSING_RPCS.includes(name)) return send(res, 404, { code: "PGRST202", message: `Could not find the function public.${name} in the schema cache`, details: null, hint: null });
        if (!(name in rpcs)) state.unknown.add(`rpc ${name}`);
        return send(res, 200, name in rpcs ? rpcs[name](args) : null);
      }
      if (p.startsWith("/rest/v1/")) return await rest(req, res, url, bodyText);
      if (p.startsWith("/storage/")) return send(res, 200, {});
      send(res, 404, { message: "not mocked", path: p });
    } catch (e) { send(res, 500, { message: String(e?.stack ?? e) }); }
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await startMock(Number(process.env.PORT) || 54321);
  console.log("mock supabase on", process.env.PORT || 54321);
}
