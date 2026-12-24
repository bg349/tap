import { PrivateSession } from "@/components/privacy/PrivateSession";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo, PageHead } from "@/components/Logo";
import { card } from "@/components/ui";
import { fetchPlayer } from "@/lib/providers/steam/api";
import { instantLinkEnabled, isInstantSource } from "@/lib/verification/instant";
import { healLegacyXbox } from "@/lib/verification/xbox-link";
import { ensureProfile } from "@/lib/supabase/profile";
import { createClient, getUser } from "@/lib/supabase/server";
import type { LinkView } from "@/lib/verification/config";
import { signOut } from "@/app/auth/actions";
import { SteamCard } from "./SteamCard";
import { isShelved } from "@/lib/providers/shelved";
import { twitchEnabled } from "@/lib/providers/twitch/api";
import { ownerGamertag, xboxEnabled } from "@/lib/providers/xbox/api";
import { VerifyCard } from "./VerifyCard";
import { HevyCard } from "./HevyCard";
import { WordleCard } from "./WordleCard";
import { wordleEnabled } from "@/lib/providers/wordle";
import { hevyEnabled } from "@/lib/providers/hevy";
import { spotifyEnabled } from "@/lib/providers/spotify";
import { SpotifyCard } from "./SpotifyCard";
import { DataPrivacy } from "./DataPrivacy";
import { TapcapHistory } from "./TapcapHistory";
import { MasterPause } from "./PauseControls";
import { CalmToggle, LeaderboardOptOut } from "@/components/privacy/CalmMode";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { AppGrid, type AppItem } from "./AppGrid";
import { ProviderIcon } from "@/components/ProviderIcon";
import { anilistEnabled } from "@/lib/providers/anilist";

export const metadata: Metadata = { title: "Link accounts · Tap" };

export default function AccountPage({ searchParams }: { searchParams: Promise<{ steam?: string; xbox?: string; spotify?: string; tour?: string; find?: string; wordle?: string; m?: string }> }) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
        <form action={signOut}>
          <button type="submit" className="hit text-sm text-[var(--muted)] underline-offset-4 hover:underline">
            Sign out
          </button>
        </form>
      </header>
      <Suspense fallback={<div className={`${card} mt-14 h-48 animate-pulse`} />}>
        <Account searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

interface Row {
  source: string;
  external_username: string | null;
  audience: string;
  paused: boolean;
  verified_at: string | null;
  verify_code: string | null;
  verify_expires_at: string | null;
  /** Linked by typing the username and not proven yet (only after pending-sql/instant_link.sql; absent before). */
  unproven?: boolean;
}

function toView(row: Row | undefined, failing = false): LinkView {
  const expired = row?.verify_expires_at ? new Date(row.verify_expires_at) < new Date() : false;
  return {
    account: row?.external_username ?? null,
    status: !row ? "none" : row.verified_at ? (row.unproven ? "claimed" : "verified") : row.verify_code && !expired ? "pending" : row.verify_code ? "expired" : "unverified",
    code: row?.verified_at && !row.unproven ? null : (expired ? null : (row?.verify_code ?? null)),
    expiresAt: row?.verify_expires_at ?? null,
    paused: Boolean(row?.paused),
    audience: row?.audience === "friends" ? "friends" : "only-me",
    failing,
  };
}

async function Account({ searchParams }: { searchParams: Promise<{ steam?: string; xbox?: string; spotify?: string; tour?: string; find?: string; wordle?: string; m?: string }> }) {
  const user = await getUser();
  if (!user) redirect("/login");
  const { steam: steamResult, xbox: xboxResult, spotify: spotifyResult, tour, find, wordle: wordleKind, m: wordleMsg } = await searchParams;

  const supabase = await createClient();
  await ensureProfile(supabase, user);
  // The unproven column exists only after pending-sql/instant_link.sql; until then read without it.
  const withFlag = await supabase
    .from("connections")
    .select("source, external_username, audience, paused, verified_at, verify_code, verify_expires_at, unproven")
    .eq("user_id", user.id)
    .returns<Row[]>();
  const { data } = withFlag.error
    ? await supabase.from("connections").select("source, external_username, audience, paused, verified_at, verify_code, verify_expires_at").eq("user_id", user.id).returns<Row[]>()
    : withFlag;
  // A gamertag typed before Xbox verification was switched off is linked now, so nobody is left stuck on "needs verification".
  const xrow = (data ?? []).find((r) => r.source === "xbox");
  if (xboxEnabled() && xrow && !xrow.verified_at && xrow.external_username && !(xrow.verify_expires_at && new Date(xrow.verify_expires_at) > new Date()) && (await healLegacyXbox(supabase, user.id, xrow.external_username))) {
    xrow.verified_at = new Date().toISOString();
    xrow.verify_code = null;
    xrow.audience = "friends";
  }
  const { data: prof } = await supabase.from("profiles").select("sharing_paused").eq("id", user.id).maybeSingle();
  const masterPaused = Boolean(prof?.sharing_paused);
  const { data: lo } = await supabase.from("profiles").select("hide_from_leaderboards").eq("id", user.id).maybeSingle();
  const hideLb = Boolean((lo as { hide_from_leaderboards?: boolean } | null)?.hide_from_leaderboards);
  const { data: th } = await supabase.from("profiles").select("tapcap_days").eq("id", user.id).maybeSingle();
  const tapcapDays = (th as { tapcap_days?: number | null } | null)?.tapcap_days ?? null;
  // Separate read so Account keeps working if the column is ever missing.
  const { data: fc } = await supabase.from("connections").select("source, fail_count").eq("user_id", user.id).gte("fail_count", 3);
  const failing = new Set(((fc ?? []) as { source: string }[]).map((r) => r.source));
  // Steam shows nothing for a private profile; tell the owner why instead of leaving them guessing.
  const steamRow = (data ?? []).find((r) => r.source === "steam" && r.verified_at && r.external_username);
  const steamPrivate = steamRow ? await fetchPlayer(steamRow.external_username as string).then((p) => Boolean(p) && p!.communityvisibilitystate !== 3).catch(() => false) : false;
  const by = new Map((data ?? []).map((r) => [r.source, r]));
  const view = (s: string) => toView(by.get(s), failing.has(s));
  // An old link with no code and no verification still needs proving: show it as "needs verification".
  const legacy = (s: string) => {
    const r = by.get(s);
    return Boolean(r && !r.verified_at && !r.verify_code);
  };
  const chess = view("chesscom");

  const vc = (source: Parameters<typeof VerifyCard>[0]["source"], icon: React.ReactNode, blurb?: string) => (
    <VerifyCard masterPaused={masterPaused} source={source} view={view(source)} icon={icon} blurb={blurb} instant={isInstantSource(source)} />
  );
  const apps: AppItem[] = [
    { id: "chesscom", name: "Chess.com", category: "Chess & board", node: <VerifyCard instant={isInstantSource("chesscom")} masterPaused={masterPaused} source="chesscom" view={chess} icon={<ProviderIcon source="chesscom" className="size-7" />} /> },
    { id: "lichess", name: "Lichess", category: "Chess & board", node: vc("lichess", <ProviderIcon source="lichess" className="size-7" />, "Shows your Lichess games and ratings, and when you're playing right now.") },
    ...(isShelved("lastfm") ? [] : [{ id: "lastfm", name: "Last.fm", category: "Music", node: vc("lastfm", <ProviderIcon source="lastfm" className="size-7" />, "Shows what you're listening to. Connect Spotify or Apple Music inside Last.fm and your plays appear here.") }]),
    { id: "letterboxd", name: "Letterboxd", category: "Film & TV", node: <VerifyCard instant={isInstantSource("letterboxd")} masterPaused={masterPaused} source="letterboxd" view={view("letterboxd")} icon={<ProviderIcon source="letterboxd" className="size-7" />} /> },
    { id: "duolingo", name: "Duolingo", category: "Learning", node: vc("duolingo", <ProviderIcon source="duolingo" className="size-7" />, "Shows when you practice, your streak and your courses. Your Duolingo profile needs to be public.") },
    ...(isShelved("reddit") ? [] : [{ id: "reddit", name: "Reddit", category: "Social", node: vc("reddit", <ProviderIcon source="reddit" className="size-7" />, "Shows your Reddit posts and comments, and your karma.") }]),
    ...(isShelved("github") ? [] : [{ id: "github", name: "GitHub", category: "Dev", node: vc("github", <ProviderIcon source="github" className="size-7" />, "Shows your commits, pull requests, reviews and stars, and how long your coding streak is.") }]),
    ...(anilistEnabled() ? [{ id: "anilist", name: "AniList", category: "Anime & manga", node: vc("anilist", <ProviderIcon source="anilist" className="size-7" />, "Shows your anime and manga list updates. Your AniList profile needs to be public.") }] : []),
    ...(isShelved("bluesky") ? [] : [
      { id: "youtube", name: "YouTube", category: "Video", node: vc("youtube", <ProviderIcon source="youtube" className="size-7" />, "Shows your new video uploads. Your channel needs to be public.") },
      { id: "listenbrainz", name: "ListenBrainz", category: "Music", node: vc("listenbrainz", <ProviderIcon source="listenbrainz" className="size-7" />, "Shows what you're listening to, live. ListenBrainz is the free replacement for Last.fm, which now charges for access. For live updates, scrobble to ListenBrainz with Web Scrobbler or Pano Scrobbler. Spotify plays sent through ListenBrainz show up only after the song finishes.") },
      { id: "mastodon", name: "Mastodon", category: "Social", node: vc("mastodon", <ProviderIcon source="mastodon" className="size-7" />, "Shows your public Mastodon posts and your follower count.") },
      { id: "bluesky", name: "Bluesky", category: "Social", node: vc("bluesky", <ProviderIcon source="bluesky" className="size-7" />, "Shows your public Bluesky posts and your follower count.") },
      { id: "hackernews", name: "Hacker News", category: "Social", node: vc("hackernews", <ProviderIcon source="hackernews" className="size-7" />, "Shows the stories you share and the comments you leave, plus your karma.") },
      { id: "codeforces", name: "Codeforces", category: "Dev", node: vc("codeforces", <ProviderIcon source="codeforces" className="size-7" />, "Shows the problems you solve and your contest rating.") },
    ]),
    ...(spotifyEnabled() ? [{ id: "spotify", name: "Spotify", category: "Music", node: <SpotifyCard masterPaused={masterPaused} result={spotifyResult} view={view("spotify")} icon={<ProviderIcon source="spotify" className="size-7" />} /> }] : []),
    ...(hevyEnabled() ? [{ id: "hevy", name: "Hevy", category: "Fitness", node: <HevyCard masterPaused={masterPaused} view={view("hevy")} icon={<ProviderIcon source="hevy" className="size-7" />} /> }] : []),
    ...(wordleEnabled() ? [{ id: "wordle", name: "Wordle", category: "Games", node: <WordleCard masterPaused={masterPaused} view={view("wordle")} flash={wordleKind && wordleMsg ? { kind: wordleKind, m: wordleMsg.slice(0, 120) } : undefined} icon={<ProviderIcon source="wordle" className="size-7" />} /> }] : []),
    { id: "roblox", name: "Roblox", category: "Gaming", node: vc("roblox", <ProviderIcon source="roblox" className="size-7" />, "Shows the badges you earn in Roblox games. Your Roblox profile needs to be public.") },
    { id: "steam", name: "Steam", category: "Gaming", node: <SteamCard view={view("steam")} result={steamResult} privateProfile={steamPrivate} /> },
    ...(twitchEnabled() ? [{ id: "twitch", name: "Twitch", category: "Streaming", node: vc("twitch", <ProviderIcon source="twitch" className="size-7" />, "Shows when you go live, your stream titles, past broadcasts and clips.") }] : []),
    ...(xboxEnabled() ? [{
      id: "xbox", name: "Xbox", category: "Gaming",
      node: (
        <VerifyCard
          masterPaused={masterPaused} source="xbox" tap={await ownerGamertag()}
                    view={view("xbox")} icon={<ProviderIcon source="xbox" className="size-7" />}
          blurb="Shows the game you're playing on Xbox and what you played lately. Your Xbox profile needs to be public."
        />
      ),
    }] : []),
  ];

  return (
    <>
      {tour && (
        <Link href="/welcome?replay=1" className="mt-10 -mb-6 inline-flex w-fit items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-sm font-medium">
          ← Back to the tour
        </Link>
      )}
      <PageHead icon="link" title="Link accounts" />
      <p className="page-sub">
        {instantLinkEnabled() ? "Type your username and it links in seconds. Friends see it marked Unverified until you prove it's yours, and you choose who sees it." : "Prove each account is really yours, then choose who sees it."} Signed in as {user.email}. Edit your name, photo and bio on your <Link href="/profile?edit=1" className="underline underline-offset-4">Profile</Link>.
      </p>
      {["chesscom", "lastfm", "letterboxd", "lichess", "duolingo", ...(isShelved("reddit") ? [] : ["reddit"]), ...(isShelved("github") ? [] : ["github"]), "roblox", ...(anilistEnabled() ? ["anilist"] : []), ...(isShelved("bluesky") ? [] : ["youtube", "bluesky", "hackernews", "codeforces", "listenbrainz", "mastodon"]), ...(twitchEnabled() ? ["twitch"] : []), "steam", ...(xboxEnabled() ? ["xbox"] : [])].some(legacy) && (
        <p className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-sm">
          To keep accounts safe, links now need a quick ownership check. Your existing links are saved, but stay hidden from friends until you verify them below.
        </p>
      )}

      <h2 className="mt-12 text-xl font-semibold tracking-tight">Linked apps</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">{instantLinkEnabled() ? "Link in seconds, prove it later, and choose who sees it." : "Prove each account is yours, then choose who sees it."}</p>
      <AppGrid items={apps} initialQuery={typeof find === "string" ? find.slice(0, 40) : ""} />
      <TapcapHistory days={tapcapDays} />

      <Link href="/first-month" className="mt-12 flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-sm">
        <span><span className="font-semibold">My first month</span><span className="block text-[var(--muted)]">A picture of your first month on Tap to save or post.</span></span>
        <span aria-hidden>→</span>
      </Link>

      <Link href="/notifications#settings" className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-sm">
        <span><span className="font-semibold">Notification settings</span><span className="block text-[var(--muted)]">Push, quiet hours and TapCap reminders now live on the Notifications page.</span></span>
        <span aria-hidden>→</span>
      </Link>

      <h2 className="mt-12 text-xl font-semibold tracking-tight">Privacy</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Pause sharing, go quiet, or step back from leaderboards. Nothing is public.</p>
      <div id="pause" className="mt-4 grid scroll-mt-6 gap-4 md:grid-cols-2 [&>*]:!mt-0">
        <MasterPause paused={masterPaused} />
        <PrivateSession variant="card" />
      </div>

      <CalmToggle />
      <LeaderboardOptOut hidden={hideLb} />
      <p className="mt-3 px-1 text-sm text-[var(--muted)]">
        Sharing here is always optional. Nobody sees who looked at your stories, there are no public like counts, and muting a friend is silent. Pause whenever you like and nobody is told.
      </p>

      <h2 className="mt-12 text-xl font-semibold tracking-tight">Look and feel</h2>
      <ThemeToggle />

      <h2 className="mt-12 text-xl font-semibold tracking-tight">Your data and account</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Download everything, or delete your account for good.</p>
      <DataPrivacy
        masterPaused={masterPaused}
        rows={apps.flatMap((a) => {
          const v = view(a.id);
          if (v.status !== "verified" && v.status !== "claimed") return [];
          return [{ source: a.id, name: a.name, state: v.paused ? "paused" as const : v.audience }];
        })}
      />

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/friends" className="inline-flex h-12 items-center justify-center rounded-xl border border-[var(--border)] px-5 font-medium">Friends</Link>
        <Link href="/profile?edit=1" className="inline-flex h-12 items-center justify-center rounded-xl border border-[var(--border)] px-5 font-medium">Profile</Link>
        <Link href="/account/blocked" className="inline-flex h-12 items-center justify-center rounded-xl border border-[var(--border)] px-5 font-medium">Blocked &amp; muted</Link>
      </div>
    </>
  );
}
