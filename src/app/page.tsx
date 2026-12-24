import { instantLinkEnabled } from "@/lib/verification/instant";
import Link from "next/link";
import { Suspense } from "react";
import { HomeFeed } from "@/components/home/HomeFeed";
import { AuthNav, GuestNav } from "@/components/AuthNav";
import { DeletedNotice } from "@/components/DeletedNotice";
import { InviteBanner } from "@/components/social/InviteBanner";
import { Logo } from "@/components/Logo";
import { providers as allProviders } from "@/lib/providers/registry";
import { isShelved } from "@/lib/providers/shelved";
import { twitchEnabled } from "@/lib/providers/twitch/api";
import { xboxEnabled } from "@/lib/providers/xbox/api";

// Only advertise services a visitor can actually link today (mirrors the Account page).
const providers = allProviders.filter((p) =>
  p.id === "xbox" ? xboxEnabled()
  : p.id === "twitch" ? twitchEnabled()
  : !isShelved(p.id));
// Best-known apps first, so a stranger sees names they recognise before the rest.
const FAMOUS = ["steam", "xbox", "roblox", "twitch", "youtube", "chesscom", "lichess", "letterboxd", "duolingo"];
const rank = (id: string) => { const i = FAMOUS.indexOf(id); return i < 0 ? FAMOUS.length : i; };
providers.sort((a, b) => rank(a.id) - rank(b.id));
import { ProviderIcon } from "@/components/ProviderIcon";

export default function Home(props: PageProps<"/">) {
  return (
    <Suspense fallback={<div className="flex-1" aria-busy="true" />}>
      <Gate searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Gate({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const sp = await searchParams;
  // ?n=80 style paging for "Show older activity": multiples of 40 up to 200.
  const n = Number(sp.n);
  const limit = Number.isFinite(n) ? Math.min(200, Math.max(40, Math.round(n / 40) * 40)) : 40;
  const home = await HomeFeed({ limit, notice: sp.reset === "1" ? "Your password is updated." : undefined });
  if (home) return home;
  return sp.deleted === "1" ? <><DeletedNotice /><Landing /></> : <Landing />;
}

function Landing() {
  const primary = allProviders.find((p) => p.id === "chesscom") ?? providers[0];
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <main id="main" data-wide className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-6 sm:py-8">
        <span className="rings static -right-40 top-10 hidden w-[44rem] md:block" aria-hidden><i /><i /><i /></span>
        <header className="flex items-center justify-between">
          <Logo />
          <Suspense fallback={<GuestNav />}>
            <AuthNav />
          </Suspense>
        </header>
        <Suspense fallback={null}>
          <InviteBanner />
        </Suspense>

        <section className="mt-12 grid items-center gap-12 md:mt-20 md:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold shadow-[var(--shadow)]">
              <span className="live-dot" aria-hidden /> Your friends, live in one feed
            </span>
            <h1 className="hero-title mt-5 text-5xl leading-[0.95] sm:text-7xl">
              See what your friends are up to, all in one place.
            </h1>
            <p className="mt-5 max-w-md text-lg text-[var(--muted)]">
              Tap links the accounts you already have. Games played, songs listened to and films watched land in one feed. It updates within minutes, and right away when you open Tap.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/signup" className="h-14 rounded-full bg-[var(--brand)] px-8 text-base leading-[3.5rem] font-bold text-[var(--brand-ink)] glow-brand">
                Get started free
              </Link>
              <Link href="/login" className="h-14 rounded-full border border-[var(--border)] bg-[var(--surface)] px-7 text-base leading-[3.4rem] font-medium">
                Sign in
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-2" aria-label="Supported services">
              {providers.map((p) => (
                <li key={p.id} className="chip-app inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm" style={{ "--c": `color-mix(in srgb, ${p.accent} 55%, transparent)` } as React.CSSProperties}>
                  <ProviderIcon source={p.id} className="size-4" />
                  {p.name}
                </li>
              ))}
            </ul>
          </div>

          <Preview />
        </section>

        <section className="mt-24 grid gap-4 sm:grid-cols-3">
          {[
            ["1", "Link your apps", "Connect chess.com, Lichess, Letterboxd, Duolingo and more. Public data only, no passwords. Nothing shows until you prove the account is yours."],
            ["2", "Add your friends", "Add friends by handle. Only accepted friends can see your linked apps, and you can switch any app to Only me or pause it at any time."],
            ["3", "Watch it happen", "Games, songs and films from your friends gather in one calm feed that keeps itself up to date."],
          ].map(([n, t, d]) => (
            <div key={n} className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow)]">
              <span aria-hidden className="font-display pointer-events-none absolute -right-2 -top-6 text-[7rem] leading-none font-extrabold text-[var(--brand)] opacity-[0.09]">{n}</span>
              <div className="font-display grid size-11 place-items-center rounded-2xl text-lg font-extrabold text-white grad-brand glow-brand">{n}</div>
              <h2 className="font-display mt-4 text-xl font-bold tracking-tight">{t}</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">{d}</p>
            </div>
          ))}
        </section>

        <section className="mt-12" aria-labelledby="trust-h">
          <h2 id="trust-h" className="font-display text-2xl font-bold tracking-tight">Your accounts stay yours</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["No passwords", "Tap never asks for the password of an app you link. It reads public activity only."],
              ["Friends only", instantLinkEnabled() ? "Nothing is public. Only your accepted friends see an app, and you can switch it to Only me. Apps linked without a code are marked Unverified." : "Nothing is public. Only your accepted friends see an app once it is verified, and you can switch it to Only me."],
              ["Pause or unlink", "Pause one app or everything any time. Unlinking an app removes its activity from Tap."],
              ["Delete it all", "Download your data or delete your account yourself from the Account page."],
            ].map(([t, d]) => (
              <li key={t} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">{d}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-[var(--muted)]">
            Questions? Read the <Link href="/help" className="font-medium text-[var(--fg)] underline underline-offset-4">help page</Link>.
          </p>
        </section>

        <section className="mt-12 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow)] sm:p-8">
          <form action="/profile" method="get" className="grid items-center gap-5 md:grid-cols-[1fr_1.2fr]">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight">Just want a profile card?</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Paste a {primary.accountLabel} and get a shareable card. No account needed.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id={primary.id}
                name={primary.id}
                required
                aria-label={primary.accountLabel}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={primary.accountPlaceholder}
                className="h-12 min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-base outline-none focus:border-[var(--fg)]"
              />
              <button type="submit" className="h-12 rounded-xl bg-[var(--brand)] px-5 font-semibold text-[var(--brand-ink)] transition-opacity hover:opacity-90">
                Build my card
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}

/** Illustrative sample of the feed (made-up people, not real data). */
function Preview() {
  const rows = [
    { n: "Maya", icon: "chesscom", c: "#7fa650", t: "Won by checkmate · Blitz", s: "1342", d: "▲ 9", live: true, when: "2m" },
    { n: "Leo", icon: "listenbrainz", c: "#eb743b", t: "Listened to Nights", s: "Frank Ocean", d: "", live: false, when: "4m" },
    { n: "Sam", icon: "letterboxd", c: "#00e054", t: "Watched Past Lives", s: "★★★★½", d: "", live: false, when: "12m" },
  ];
  return (
    <div className="relative mx-auto w-full max-w-sm" aria-hidden>
      <div className="absolute -inset-8 -z-10 rounded-[3rem] bg-[radial-gradient(circle_at_30%_20%,color-mix(in_srgb,var(--brand)_35%,transparent),transparent_60%),radial-gradient(circle_at_80%_90%,color-mix(in_srgb,var(--brand-3)_25%,transparent),transparent_60%)] blur-2xl" />
      <div className="rounded-[2rem] border border-[var(--border)] bg-[var(--bg)]/80 p-3 shadow-[var(--shadow-lift)] backdrop-blur md:rotate-2">
        <div className="mb-3 flex items-center justify-between rounded-2xl bg-[var(--fg)] px-4 py-3 text-[var(--bg)]">
          <span className="font-display text-base font-bold">Sample feed</span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-[var(--brand-text-inv)]">Example</span>
        </div>
        <div className="flex flex-col gap-3">
          {rows.map((r, i) => (
            <div key={r.n} className="rise relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3" style={{ animationDelay: `${i * 120}ms`, backgroundImage: `radial-gradient(14rem 6rem at 100% 0%, color-mix(in srgb, ${r.c} 18%, transparent), transparent 70%)` }}>
              <span className="absolute inset-x-0 top-0 h-1" style={{ background: r.live ? "var(--brand)" : r.c, opacity: r.live ? 1 : 0.5 }} />
              <div className="flex items-center gap-2.5">
                <span className="font-display grid size-9 place-items-center rounded-full text-sm font-bold text-white" style={{ background: `linear-gradient(140deg, ${r.c}, color-mix(in srgb, ${r.c} 55%, #2a1040))` }}>{r.n[0]}</span>
                <div className="min-w-0 flex-1 text-sm leading-tight"><b>{r.n}</b> <span className="text-[var(--muted)]"><ProviderIcon source={r.icon} className="size-4" /> · {r.when}</span></div>
                
              </div>
              <div className="mt-2 flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-3 py-2.5 text-sm">
                <span className="font-medium">{r.t}</span>
                <span className="text-[var(--muted)] tabular-nums">{r.s} <b className="text-[var(--win-text)]">{r.d}</b></span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

