import "server-only";
import type { CodeSource } from "./config";
import { conversationText, lookupGamertag } from "@/lib/providers/xbox/api";
import { fetchLichessProfile } from "@/lib/providers/lichess/api";
import { fetchChessLocation } from "@/lib/providers/chesscom/api";
import { coolingDownMs, markBlocked, RateLimitedError } from "@/lib/providers/polite";
import { fetchRedditProfile } from "@/lib/providers/reddit/api";
import { fetchTwitchProfile } from "@/lib/providers/twitch/api";
import { fetchGithubProfile } from "@/lib/providers/github/api";
import { fetchRobloxProfile } from "@/lib/providers/roblox/api";
import { fetchDuolingoProfile } from "@/lib/providers/duolingo/api";
import { fetchAnilistProfile } from "@/lib/providers/anilist/api";
import { fetchBskyProfile } from "@/lib/providers/bluesky/api";
import { fetchHnProfile } from "@/lib/providers/hackernews/api";
import { fetchCfProfile } from "@/lib/providers/codeforces/api";
import { fetchYtChannel } from "@/lib/providers/youtube/api";
import { fetchMastoProfile } from "@/lib/providers/mastodon/api";

const UA = "Tap/0.1 (account verification; https://github.com/bg349/tap)";
const LETTERBOXD = process.env.LETTERBOXD_BASE ?? "https://letterboxd.com";

/** "busy" = the service is rate limiting us or is down for now: not an answer about the code or the username. */
export type ProofResult = "found" | "missing" | "no_such_account" | "unreachable" | "busy";

/** The cool-down name shared with the activity sync (chess.com and Lichess); the other apps get their own, kept only for proof checks. */
const serviceKey = (s: CodeSource) => (s === "chesscom" ? "chess.com" : s);

import { hasCodeBase, classifyMissing, type MissingKind } from "./proof-text";
export type { MissingKind };

/** Like findCode, and when the code isn't there says whether a cut-off or older code is. Only reads, never writes. */
export async function inspectCode(source: CodeSource, account: string, code: string): Promise<{ result: ProofResult; missing?: MissingKind; retryMs?: number }> {
  // While the service is cooling down (after a rate limit, or because Tap's sync hit one) don't ask it at all.
  const waiting = coolingDownMs(serviceKey(source));
  if (waiting > 0) return { result: "busy", retryMs: waiting };
  const sink = { text: "" };
  let result = await findCode(source, account, code, sink);
  if (result === "unreachable") {
    markBlocked(serviceKey(source), Number(process.env.PROOF_BUSY_MS) || 30_000);
    result = "busy";
  }
  if (result === "busy") return { result, retryMs: Math.max(5000, coolingDownMs(serviceKey(source))) };
  return result === "missing" ? { result, missing: classifyMissing(sink.text, code) } : { result };
}

async function get(url: string, accept: string) {
  return fetch(url, { headers: { "User-Agent": UA, Accept: accept }, cache: "no-store", signal: AbortSignal.timeout(8000) });
}

/** Reads the user's public profile and looks for their one-time code in the field we asked them to edit. */
export async function findCode(source: CodeSource, account: string, code: string, sink?: { text: string }): Promise<ProofResult> {
  const hasCode = (text: string, c: string) => { if (sink) sink.text = text; return hasCodeBase(text, c); };
  try {
    if (source === "chesscom") {
      const location = await fetchChessLocation(account);
      if (location === null) return "no_such_account";
      return hasCode(location, code) ? "found" : "missing";
    }
    if (source === "lastfm") {
      // last.fm's website refuses server requests (406), so read "Name" through the official API.
      const key = process.env.LASTFM_API_KEY;
      if (!key) return "unreachable";
      const qs = new URLSearchParams({ method: "user.getinfo", user: account, api_key: key, format: "json" });
      const res = await get(`https://ws.audioscrobbler.com/2.0/?${qs}`, "application/json");
      const body = (await res.json().catch(() => null)) as { error?: number; user?: { realname?: string } } | null;
      if (body?.error === 6 || res.status === 404) return "no_such_account";
      if (!res.ok || !body || body.error) return "unreachable";
      return hasCode(body.user?.realname ?? "", code) ? "found" : "missing";
    }
    if (source === "lichess") {
      const p = await fetchLichessProfile(account, true);
      if (!p) return "no_such_account";
      return hasCode(p.bio, code) ? "found" : "missing";
    }
    if (source === "reddit") {
      const p = await fetchRedditProfile(account);
      if (!p) return "no_such_account";
      return hasCode(p.about, code) ? "found" : "missing";
    }
    if (source === "twitch") {
      const p = await fetchTwitchProfile(account);
      if (!p) return "no_such_account";
      return hasCode(p.bio, code) ? "found" : "missing";
    }
    if (source === "github") {
      const p = await fetchGithubProfile(account);
      if (!p) return "no_such_account";
      return hasCode(`${p.bio} ${p.name}`, code) ? "found" : "missing";
    }
    if (source === "roblox") {
      const p = await fetchRobloxProfile(account);
      if (!p) return "no_such_account";
      return hasCode(p.description, code) ? "found" : "missing";
    }
    if (source === "anilist") {
      const p = await fetchAnilistProfile(account);
      if (!p) return "no_such_account";
      return hasCode(p.about, code) ? "found" : "missing";
    }
    if (source === "bluesky") {
      const p = await fetchBskyProfile(account);
      if (!p) return "no_such_account";
      return hasCode(p.bio, code) ? "found" : "missing";
    }
    if (source === "hackernews") {
      const p = await fetchHnProfile(account);
      if (!p) return "no_such_account";
      return hasCode(p.about, code) ? "found" : "missing";
    }
    if (source === "codeforces") {
      const p = await fetchCfProfile(account);
      if (!p) return "no_such_account";
      return hasCode(p.editable, code) ? "found" : "missing";
    }
    if (source === "youtube") {
      const c = await fetchYtChannel(account);
      if (!c) return "no_such_account";
      return hasCode(c.description, code) ? "found" : "missing";
    }
    if (source === "mastodon") {
      const p = await fetchMastoProfile(account);
      if (!p) return "no_such_account";
      return hasCode(p.bio, code) ? "found" : "missing";
    }
    if (source === "listenbrainz") {
      const lb = await get(`${process.env.LISTENBRAINZ_API_BASE ?? "https://api.listenbrainz.org/1"}/user/${encodeURIComponent(account)}/listen-count`, "application/json");
      if (lb.status === 404) return "no_such_account";
      if (!lb.ok) return "unreachable";
      // ListenBrainz has no bio of its own; it shares the MusicBrainz account, whose public profile page carries the biography.
      const mb = await get(`https://musicbrainz.org/user/${encodeURIComponent(account)}`, "text/html");
      if (mb.status === 404) return "no_such_account";
      if (!mb.ok) return "unreachable";
      return hasCode(await mb.text(), code) ? "found" : "missing";
    }
    if (source === "duolingo") {
      const p = await fetchDuolingoProfile(account);
      if (!p) return "no_such_account";
      return hasCode(`${p.name} ${p.bio}`, code) ? "found" : "missing";
    }
    if (source === "xbox") {
      const who = await lookupGamertag(account, true);
      if (!who) return "no_such_account";
      if (hasCode(`${who.bio} ${who.proofText}`, code)) return "found";
      // Profile fields can't be edited by everyone, so a message containing the code also proves ownership.
      return hasCode(await conversationText(who.xuid), code) ? "found" : "missing";
    }
    // letterboxd's profile page sits behind Cloudflare, but the public RSS feed is open and carries review text.
    const res = await get(`${LETTERBOXD}/${encodeURIComponent(account)}/rss/`, "application/rss+xml");
    if (res.status === 404) return "no_such_account";
    if (!res.ok) return "unreachable";
    return hasCode(await res.text(), code) ? "found" : "missing";
  } catch (e) {
    return e instanceof RateLimitedError ? "busy" : "unreachable";
  }
}
