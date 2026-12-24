import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { PeopleYouMayKnow } from "@/components/social/PeopleYouMayKnow";
import { card } from "@/components/ui";
import { CalmToggle } from "@/components/privacy/CalmMode";
import { ensureVapid } from "@/lib/push/vapid";
import { PushSettings } from "@/components/notifications/PushSettings";
import { ProviderIcon } from "@/components/ProviderIcon";
import { isShelved } from "@/lib/providers/shelved";
import { TourLink } from "./TourLink";
import { validToken } from "@/lib/social/circle-token";
import { WelcomeFlow, type WelcomeStep } from "./WelcomeFlow";
import { invitePreview } from "@/lib/social/discovery";
import { relationTo } from "@/lib/social/queries";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Welcome · Tap" };

export default function WelcomePage(props: PageProps<"/welcome">) {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <Logo />
      <Suspense fallback={<div className={`${card} mt-10 h-64 animate-pulse`} />}>
        <Welcome searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

const QUICK: [string, string][] = [["chesscom", "Chess.com"], ["lichess", "Lichess"], ["letterboxd", "Letterboxd"], ["duolingo", "Duolingo"], ["roblox", "Roblox"], ["listenbrainz", "ListenBrainz"]].filter(([id]) => id !== "listenbrainz" || !isShelved("listenbrainz")) as [string, string][];
const cta = "inline-flex h-11 items-center rounded-full bg-[var(--brand)] px-5 text-sm font-semibold text-[var(--brand-ink)]";
const ghost = "inline-flex h-11 items-center rounded-full border border-[var(--border)] px-5 text-sm font-medium";

async function Welcome({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const user = await getUser();
  if (!user) redirect("/login");
  const { from, replay, circle: circleParam } = await searchParams;
  // A circle invite that was waiting for sign-up: the tour is skippable, then the person lands on the circle.
  const circle = typeof circleParam === "string" && validToken(circleParam) ? circleParam : null;
  const next = circle ? `/circle/${circle}` : "/";
  // Finished or skipped once: never offered again (unless opened on purpose with ?replay=1).
  if (!replay && (await cookies()).get("tap_welcomed")?.value === "1") redirect(next);

  const supabase = await createClient();
  const inviter = typeof from === "string" ? await invitePreview(supabase, from) : null;
  // Say what is true right now (asked, already friends), not what the link says should have happened.
  const inviterRelation = inviter ? (await supabase.from("profiles").select("id").eq("handle", inviter.handle).maybeSingle().then(({ data }) => (data ? relationTo(supabase, user.id, data.id) : null))) : null;

  let vapidKey = "";
  try {
    const { data: pk } = await supabase.rpc("push_public_key");
    vapidKey = (pk as string | null) ?? "";
    if (!vapidKey && process.env.CRON_SECRET) vapidKey = (await ensureVapid(supabase, process.env.CRON_SECRET))?.public_key ?? "";
  } catch {}
  const prefs = { friend_request: true, friend_accepted: true, reaction: true, comment: true, join_in: true, tapcap: true };

  const steps: WelcomeStep[] = [
    {
      id: "apps",
      title: "Link your first app",
      blurb: "Chess.com, Lichess, Letterboxd, Duolingo, Roblox and more. Nothing shows until you prove an account is yours, then your friends can see it. You can switch any app to Only me.",
      body: (
        <div className={card}>
          <p className="text-sm text-[var(--muted)]">Tap one you use. It takes about a minute: you type your username, then paste a short code into that app&apos;s profile to prove it&apos;s yours. You can add the rest later.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {QUICK.map(([id, name]) => (
              <TourLink key={id} href={`/account?tour=1&find=${encodeURIComponent(name)}`} next={1} className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 text-sm font-medium">
                <ProviderIcon source={id} className="size-4" />{name}
              </TourLink>
            ))}
          </div>
          <TourLink href="/account?tour=1" next={1} className={`${cta} mt-4`}>See all apps</TourLink>
          <p className="mt-3 text-xs text-[var(--muted)]">There&apos;s a &ldquo;Back to the tour&rdquo; link at the top of that page.</p>
        </div>
      ),
    },
    {
      id: "friends",
      title: "Bring your people",
      blurb: "Tap is better with friends. They see what you're up to right now, only if you let them.",
      body: (
        <>
          {inviter && (inviterRelation?.state === "friends" || inviterRelation?.state === "sent") && (
            <p role="status" className="mb-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm">
              {inviterRelation.state === "friends" ? (
                <>You and <Link href={`/u/${inviter.handle}`} className="font-semibold underline-offset-4 hover:underline">{inviter.displayName}</Link> are friends now. You&apos;ll see each other&apos;s activity as soon as an app is shared.</>
              ) : (
                <>You joined through <Link href={`/u/${inviter.handle}`} className="font-semibold underline-offset-4 hover:underline">{inviter.displayName}</Link>&apos;s invite, so we sent them a friend request. You&apos;ll see each other&apos;s activity once they accept.</>
              )}
            </p>
          )}
          <div className={card}>
            <p className="text-sm text-[var(--muted)]">Share your personal invite link, or look someone up by username.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/invite" className={cta}>Invite friends</Link>
              <Link href="/friends" className={ghost}>Search by username</Link>
            </div>
          </div>
          <PeopleYouMayKnow limit={5} title="Already on Tap" />
        </>
      ),
    },
    {
      id: "notifications",
      title: "Stay in the loop",
      blurb: "Get a nudge for friend requests, reactions, comments and your daily TapCap. Turn it on for this device, or skip.",
      body: <div className="-mt-6"><PushSettings initial={prefs} vapidKey={vapidKey} /></div>,
    },
    {
      id: "privacy",
      title: "You're in control",
      blurb: "A few things worth knowing before you go.",
      body: (
        <>
          <ul className={`${card} space-y-4 text-sm`}>
            <li><span className="font-semibold">Friends only.</span> <span className="text-[var(--muted)]">Nothing is public. Once an app is verified, your accepted friends can see it. Each app can be switched to just you, or paused.</span></li>
            <li><span className="font-semibold">Pause any time.</span> <span className="text-[var(--muted)]">Pause one app, or everything at once, from Account. Friends simply see nothing.</span></li>
            <li><span className="font-semibold">Block, mute or report.</span> <span className="text-[var(--muted)]">On any profile, from the three-dot menu.</span></li>
          </ul>
          <CalmToggle />
        </>
      ),
    },
  ];

  return <WelcomeFlow steps={steps} next={next} />;
}
