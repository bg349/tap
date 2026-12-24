import Link from "next/link";
import { Suspense } from "react";
import { MeChip } from "./MeChip";
import { PrivateSession } from "@/components/privacy/PrivateSession";
import { Logo } from "@/components/Logo";
import { ActivityPanel } from "./ActivityPanel";
import { MusicPulse } from "./MusicPulse";
import { UnreadProvider } from "@/components/notifications/UnreadProvider";
import { TzCookie } from "@/components/streaks/TzCookie";
import { SidebarLinks, TabBar } from "./NavLinks";
import { InstallHint } from "./InstallHint";
import { AppFeel } from "./AppFeel";

/** Logged-in frame: top bar (mobile), left sidebar (desktop), bottom tabs (mobile). */
export function AppShell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <UnreadProvider>
    <TzCookie />
    <AppFeel />
    <div className="flex min-h-screen flex-1">
      <aside className="shell-side sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-[var(--border)] px-4 py-6 md:flex">
        <div className="px-3">
          <Logo />
        </div>
        <SidebarLinks />
        <div className="mt-auto">
          <Suspense fallback={null}>
            <PrivateSession variant="side" />
          </Suspense>
          <Suspense fallback={null}>
            <MeChip />
          </Suspense>
        </div>
        <div className="px-3 text-xs text-[var(--muted)]">
          <Link href="/privacy" className="hover:underline">Privacy</Link>
          <span className="mx-2">·</span>
          <Link href="/terms" className="hover:underline">Terms</Link>
        </div>
      </aside>

      <div className="shell-main flex min-w-0 flex-1 flex-col lg:pr-16">
        <header className="sticky top-0 z-20 flex min-h-14 flex-wrap items-center gap-x-2 border-b border-[var(--border)] bg-[var(--bg)]/90 px-4 backdrop-blur md:hidden">
          <Logo />
          <Suspense fallback={null}>
            <PrivateSession variant="top" />
          </Suspense>
          <Suspense fallback={null}>
            <MeChip compact />
          </Suspense>
        </header>
        <InstallHint />
        {wide ? (
          // Pages inside render their own <main>; just drop the duplicate logo header.
          <div className="shell-page flex-1 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-0">{children}</div>
        ) : (
          <main id="main" className="mx-auto w-full max-w-[470px] flex-1 px-4 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pt-8 md:pb-12">{children}</main>
        )}
      </div>

      <ActivityPanel />
      <MusicPulse />
      <TabBar />
    </div>
    </UnreadProvider>
  );
}
