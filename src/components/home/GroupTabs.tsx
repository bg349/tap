import Link from "next/link";
import { loadGroups } from "@/lib/social/groups";
import { createClient, getUser } from "@/lib/supabase/server";

/** Feed switcher: All, then one tab per friend group. Hidden until you have a group. */
export async function GroupTabs({ active }: { active?: string }) {
  const user = await getUser();
  if (!user) return null;
  const groups = await loadGroups(await createClient(), user.id);
  if (!groups.length) return null;
  const pill = (on: boolean) =>
    `shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
      on ? "border-transparent bg-[var(--fg)] text-[var(--bg)]" : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]"
    }`;
  return (
    <nav aria-label="Feed circles" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      <Link href="/" className={pill(!active)} aria-current={!active ? "page" : undefined}>All</Link>
      {groups.map((g) => (
        <Link key={g.id} href={`/groups/${g.id}`} className={pill(active === g.id)} aria-current={active === g.id ? "page" : undefined}>
          {g.name}
        </Link>
      ))}
      <Link href="/groups" className={`${pill(false)} border-dashed`}>＋ Circles</Link>
    </nav>
  );
}
