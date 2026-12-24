"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";
import { UnreadBadge, useUnread } from "@/components/notifications/UnreadProvider";
import { navItems } from "./nav";

function isActive(pathname: string, href: string) {
  if (href === "/friends" && pathname.startsWith("/invite")) return true;
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/** Left sidebar links (desktop). */
export function SidebarLinks() {
  const pathname = usePathname();
  return (
    <ul className="mt-6 flex flex-col gap-1">
      {navItems.map((item) => {
        const active = isActive(pathname, item.href);
        const cls = `${item.id === "leaderboard" ? "streak-ui " : ""}flex items-center gap-4 rounded-xl px-3 py-3 text-[15px] transition-colors ${
          active ? "font-semibold text-[var(--fg)]" : "text-[var(--fg)]/80"
        }`;
        const inner = (
          <>
            <Icon name={item.id} filled={active && item.id === "home"} />
            <span>{item.label}</span>
            {item.id === "notifications" && <UnreadBadge className="ml-auto" />}
            {!item.ready && <span className="ml-auto rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] text-[var(--muted)]">Soon</span>}
          </>
        );
        return (
          <li key={item.id}>
            {item.ready ? (
              <Link href={item.href} aria-current={active ? "page" : undefined} className={`${cls} hover:bg-[var(--surface-2)]`}>
                {inner}
              </Link>
            ) : (
              <span aria-disabled="true" className={`${cls} cursor-default opacity-50`}>{inner}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Bottom tab bar (mobile). */
export function TabBar() {
  const pathname = usePathname();
  const unread = useUnread();
  return (
    <nav
      aria-label="Main"
      className="tabbar fixed inset-x-3 bottom-[max(0.6rem,env(safe-area-inset-bottom))] z-30 rounded-3xl border border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-xl md:hidden"
    >
      <ul className="mx-auto flex max-w-xl items-stretch justify-around">
        {navItems.filter((i) => !i.desktopOnly).map((item) => {
          const active = isActive(pathname, item.href);
          const cls = `${item.id === "leaderboard" ? "streak-ui " : ""}flex h-14 flex-col items-center justify-center gap-0.5 text-[10px] ${
            active ? "text-[var(--brand-text)]" : "text-[var(--muted)]"
          }`;
          const inner = (
            <>
              <span className="relative">
                <Icon name={item.id} className="size-6" filled={active && item.id === "home"} />
                {item.id === "notifications" && <UnreadBadge className="absolute -top-1.5 -right-2.5 !min-w-[16px] !text-[10px] !leading-4" />}
              </span>
              <span className="sr-only">{item.label}</span>
            </>
          );
          return (
            <li key={item.id} className="flex-1">
              {item.ready ? (
                <Link href={item.href} aria-label={item.id === "notifications" && unread > 0 ? `${item.label}, ${unread} unread` : item.label} aria-current={active ? "page" : undefined} className={cls}>
                  {inner}
                </Link>
              ) : (
                <span aria-label={`${item.label} (coming soon)`} className={`${cls} opacity-40`}>{inner}</span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
