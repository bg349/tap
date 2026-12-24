import { instantLinkEnabled } from "@/lib/verification/instant";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = {
  title: "Privacy policy · Tap",
  description: "What Tap collects, why, and how to have it deleted.",
};

import { CONTACT_EMAIL } from "@/lib/contact";
const UPDATED = "24 December 2026";

export default function PrivacyPage() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <Logo />
      <h1 className="mt-14 text-4xl leading-[1.05] font-semibold tracking-tight">
        Privacy policy
      </h1>
      <p className="mt-3 text-sm text-[var(--muted)]">Last updated {UPDATED}</p>
      <p className="mt-6">
        Tap lets you link your accounts and share one profile with friends. This page explains,
        in plain language, what we collect, why, and the choices you have. We keep it short
        because we collect very little.
      </p>

      <Section title="What we collect">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Account details.</strong> When you sign up with email, Google or Apple, we
            receive your email address and, if the provider shares them, your name and profile
            picture. We never see your Google or Apple password.
          </li>
          <li>
            <strong>Profile.</strong> The username, display name, short bio and photo you choose.
            Every signed-in Tap member can find and see these, so don&apos;t put anything in them
            you want private.
          </li>
          <li>
            <strong>Linked accounts and activity.</strong> The usernames you link (for example
            chess.com, Steam, Letterboxd, Lichess, Duolingo, Xbox, Roblox,
            ListenBrainz and others). Using them, we fetch public activity those services already
            make available and store it as your feed. {instantLinkEnabled() ? "An app you typed in without a code is marked Unverified until you prove it. Your" : "Nothing is shown to anyone until you have proved the account is yours. After that, your"}
            accepted friends can see that app&apos;s activity unless you switch it to &ldquo;Only me&rdquo;
            or pause it. &ldquo;Only me&rdquo;, pausing, and private sessions keep it to you. If you link Hevy or Spotify, we also store the
            key or token you give us so we can keep reading your activity, and never show it to
            anyone. We never ask for your passwords to those services.
          </li>
          <li>
            <strong>Things you do in Tap.</strong> Friend requests and friendships, blocks and
            mutes, reactions, comments, captions, circles, reports you send, notification
            settings, your time zone, and the devices you turn push notifications on for.
          </li>
          <li>
            <strong>Basic technical data.</strong> Standard server logs such as IP address and
            browser type, and a sign-in cookie that keeps you logged in.
          </li>
        </ul>
      </Section>

      <Section title="How we use it">
        <p>
          Only to run Tap: signing you in, saving your linked accounts, and showing your profile
          card. We don&apos;t use your data for advertising and we don&apos;t build ad profiles.
        </p>
        <p>
          From Google, we use only your basic profile (email, name, picture). We don&apos;t
          access your Gmail, Drive, Calendar or any other Google data. Our use of information
          received from Google APIs follows the{" "}
          <a
            className="underline underline-offset-4"
            href="https://developers.google.com/terms/api-services-user-data-policy"
          >
            Google API Services User Data Policy
          </a>
          , including its Limited Use requirements.
        </p>
      </Section>

      <Section title="Who handles your data">
        <p>
          We don&apos;t sell your data and we don&apos;t share it for marketing. A few service
          providers process it on our behalf so the app works:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Supabase</strong> stores accounts, sign-in sessions, your photo, linked
            accounts and activity.
          </li>
          <li>
            <strong>Vercel</strong> hosts the website.
          </li>
          <li>
            <strong>Google and Apple</strong> handle sign-in if you choose those options.
          </li>
          <li>
            <strong>The services you link</strong> (chess.com, Steam and so on) are contacted only
            to read the activity you linked them for.
          </li>
          <li>
            <strong>Your browser&apos;s push service</strong> (Apple, Google or Mozilla) delivers
            notifications if you turn them on. <strong>Apple Music and Deezer</strong> are asked
            for a short song preview when you tap play on a song.
          </li>
        </ul>
        <p>
          Friends see your linked usernames and activity according to the audience you set for each
          app. Anyone you send your invite link to, or who types your username into it, can see your name and photo before joining.
        </p>
      </Section>

      <Section title="How long we keep it">
        <p>
          We keep your data while your account exists. When you ask us to delete your account, we
          remove your account, profile, photo, linked accounts, activity, comments and reactions,
          apart from routine backups that expire on their own schedule. Reports you filed about
          others, or others filed about you, are removed with the account involved.
        </p>
      </Section>

      <Section title="Your choices">
        <p>
          You can download all your data or delete your account yourself from the Account page, at any time. You can
          also revoke Tap&apos;s access from your Google or Apple account settings. Cookies are
          used only to keep you signed in, not for tracking.
        </p>
      </Section>

      <Section title="Children">
        <p>Tap is not meant for children under 13, and we don&apos;t knowingly collect their data.</p>
      </Section>

      <Section title="Changes and contact">
        <p>
          If we change this policy, we&apos;ll update the date above.{" "}
          {CONTACT_EMAIL ? (
            <>Questions: <a className="font-medium underline underline-offset-4" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></>
          ) : (
            <>A contact address will be added here. You never need one to delete your data: do it yourself on the Account page.</>
          )}
        </p>
      </Section>

      <p className="mt-10 text-sm">
        <Link href="/" className="text-[var(--muted)] underline-offset-4 hover:underline">
          ← Back to Tap
        </Link>
      </p>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-9 space-y-3 text-[15px] leading-relaxed">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}
