import { instantLinkEnabled } from "@/lib/verification/instant";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { CONTACT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Help · Tap",
  description: "Answers about linking apps, who sees what, why nothing shows up, and how to unlink, report a problem or delete everything.",
  alternates: { canonical: "/help" },
};

/** True only once INSTANT_LINK=1 is set: then an app typed in without a code is shown to friends, marked Unverified. The wording must follow. */
const INSTANT = instantLinkEnabled();

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: "What is Tap?",
    a: "Tap shows what your friends have been up to lately: games played, songs listened to, films watched and more, gathered in one feed from the apps you link. You choose which of your apps your friends can see.",
  },
  {
    q: "Why does Tap ask me to put a code in my profile?",
    a: "It proves the account is really yours, so nobody can link someone else's account and pretend to be them. You copy a one-time code, paste it into the profile or bio of the app you are linking, and press Verify. The code works once and expires after 30 minutes, and you can delete it from your profile afterwards. " + (INSTANT ? "Typing a username links it at once for apps that allow it, and your friends see it marked Unverified until you prove it with the code." : "Until an account is verified, nothing from it is shown to anyone."),
  },
  {
    q: "Do you need my passwords?",
    a: "No. Tap never asks for the password of any app you link. It reads only what those apps already show publicly about an account, and " + (INSTANT ? "friends see an app you typed in as Unverified until you prove it is yours" : "nothing is shown to anyone until you have proved the account is yours") + ". A few apps are different: Hevy needs the key you give us, and Spotify, Steam, Xbox, Lichess and Mastodon can be proved by signing in on their own pages (Tap learns only your username and keeps no access afterwards). Those keys and tokens are kept private and never shown to anyone.",
  },
  {
    q: "Who can see what?",
    a: (
      <>
        Nothing is public. {INSTANT ? "An account you link is shown to your accepted friends straight away, marked Unverified until you prove it is yours with a code." : "An account you link shows to nobody until you have proved it is yours. After that, your accepted friends can see it."} Strangers never can. You can switch any app to <b>Only me</b>, and pause one app or everything at any time. Your name, handle, photo and bio are visible to other signed-in Tap members, so keep anything private out of them. Your name and photo also show on your invite page to anyone who has your invite link or types your username into it. You can see your own summary on the Account page, under <b>Who sees what</b>.
      </>
    ),
  },
  {
    q: "Why is nothing showing up in my feed?",
    a: "A few common reasons: the app is not verified yet (finish the code step); it is paused or set to Only me (you can check under Account); the account has no recent public activity; or the app hides its activity unless the profile is public. Tap checks again whenever you open it, and slow apps can take a few minutes. Your friends also only appear once they have accepted your request and linked something.",
  },
  {
    q: "How do I unlink an app?",
    a: "Open Account, find the app under Your apps and press Unlink. Tap stops reading it straight away, and its activity disappears from your friends' feeds.",
  },
  {
    q: "How do I delete everything?",
    a: "Open Account, then Theme and data, and choose Delete my account. It removes your profile, linked accounts, feed activity, reactions, comments and friendships, and cannot be undone. On the same page you can first download a copy of your data.",
  },
  {
    q: "How do I report a person or a comment?",
    a: "Open their profile or the comment and press Report. Choose a reason and send it. Reports are read by the person who runs Tap. You can also block or mute anyone from their profile, which takes effect at once. Blocked and muted people are listed under Account, Blocked & muted.",
  },
  {
    q: "How do I report a problem with Tap itself?",
    a: CONTACT_EMAIL ? (
      <>
        Email <a className="underline underline-offset-4" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and tell us what you were doing and what you expected.
      </>
    ) : (
      "A contact address will be added here soon. Meanwhile, you can reach the person who runs Tap through whoever invited you."
    ),
  },
  {
    q: "Who is Tap for?",
    a: "Anyone aged 13 or over. Tap is meant for sharing with people you know, so you add friends by handle or invite link, and nothing is public.",
  },
];

export default function HelpPage() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8 sm:py-14">
      <Logo />
      <h1 className="mt-14 text-4xl leading-[1.05] font-semibold tracking-tight">Help</h1>
      <p className="mt-3 text-[var(--muted)]">Short answers to the things people ask most.</p>

      <div className="mt-8 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {FAQ.map((f) => (
          <details key={f.q} className="group px-5 py-4">
            <summary className="hit flex cursor-pointer list-none items-center justify-between gap-3 font-medium [&::-webkit-details-marker]:hidden">
              {f.q}
              <span aria-hidden className="text-[var(--muted)] transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-[15px] leading-relaxed text-[var(--muted)]">{f.a}</p>
          </details>
        ))}
      </div>

      <p className="mt-8 text-sm text-[var(--muted)]">
        More detail in the <Link className="underline underline-offset-4" href="/privacy">privacy policy</Link> and the{" "}
        <Link className="underline underline-offset-4" href="/terms">terms</Link>.
      </p>
      <p className="mt-6 text-sm">
        <Link href="/" className="text-[var(--muted)] underline-offset-4 hover:underline">← Back to Tap</Link>
      </p>
    </main>
  );
}
