import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/feed/Avatar";
import { LiveNow, livePosts } from "@/components/feed/LiveNow";
import { PostCard } from "@/components/feed/PostCard";
import { PostGroup } from "@/components/feed/PostGroup";
import { CircleInviteCard } from "@/components/home/CircleInviteCard";
import { GroupTabs } from "@/components/home/GroupTabs";
import { Board } from "@/components/leaderboard/Board";
import { Logo } from "@/components/Logo";
import { ProviderIcon } from "@/components/ProviderIcon";
import { card, input } from "@/components/ui";
import { groupPosts } from "@/lib/feed/group";
import { loadPosts } from "@/lib/feed/queries";
import { currentTime } from "@/lib/feed/time";
import { deleteGroup, renameGroup, saveMembers } from "@/lib/social/group-actions";
import { loadGroup } from "@/lib/social/groups";
import { viewerTz } from "@/lib/feed/streaks-query";
import { LB_CATEGORIES, LB_RANGES, lbUnit, loadLeaderboard, type LbCategory, type LbRange } from "@/lib/social/leaderboard";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Circle · Tap" };

export default function GroupPage(props: PageProps<"/groups/[id]">) {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/groups" className="hit text-sm font-medium underline-offset-4 hover:underline">All circles</Link>
      </header>
      <Suspense fallback={<div className={`${card} mt-6 h-64 animate-pulse`} />}>
        <Content params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ params, searchParams }: { params: PageProps<"/groups/[id]">["params"]; searchParams: PageProps<"/groups/[id]">["searchParams"] }) {
  const user = await getUser();
  if (!user) redirect("/login");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const group = await loadGroup(supabase, user.id, id);
  if (!group) notFound();

  const editing = sp.edit === "1";
  const tab = sp.tab === "board" ? "board" : "feed";
  const range: LbRange = LB_RANGES.some((r) => r.id === sp.range) ? (sp.range as LbRange) : "today";
  const cat: LbCategory = LB_CATEGORIES.some((c) => c.id === sp.cat) ? (sp.cat as LbCategory) : "overall";
  const base = `/groups/${id}`;
  const memberIds = group.members.map((m) => m.id);

  const head = (
    <div className="mt-6">
      <div className="mb-4"><GroupTabs active={id} /></div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display truncate text-3xl font-extrabold tracking-tight">{group.name}</h1>
          <p className="text-sm text-[var(--muted)]">{memberIds.length} {memberIds.length === 1 ? "friend" : "friends"} · only you can see this circle</p>
        </div>
        <Link href={editing ? base : `${base}?edit=1`} className="shrink-0 rounded-full border border-[var(--border)] px-4 py-1.5 text-sm font-medium">
          {editing ? "Done" : "Edit"}
        </Link>
      </div>
    </div>
  );

  if (editing) {
    return (
      <>
        {head}
        <form action={saveMembers.bind(null, id)} className={`${card} mt-5`}>
          <h2 className="font-display text-lg font-bold">Who&apos;s in</h2>
          {group.friends.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--muted)]">Add some friends first, then you can add them to a circle.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {group.friends.map((f) => (
                <li key={f.id}>
                  <label className="flex cursor-pointer items-center gap-3 py-3">
                    <Avatar name={f.displayName} src={f.avatarUrl} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate font-semibold">{f.displayName}</span>
                      <span className="block truncate text-sm text-[var(--muted)]">@{f.handle}</span>
                    </span>
                    <input type="checkbox" name="m" value={f.id} defaultChecked={memberIds.includes(f.id)} className="size-5 accent-[var(--brand)]" />
                  </label>
                </li>
              ))}
            </ul>
          )}
          <button type="submit" className="mt-3 h-12 w-full rounded-xl bg-[var(--brand)] font-semibold text-[var(--brand-ink)]">Save members</button>
          <p className="mt-3 text-xs text-[var(--muted)]">
            Circles only organize your own feed. Taking someone out here doesn&apos;t unfriend them or tell them. To stop sharing with a person, remove them from your <Link href="/friends" className="underline underline-offset-4">Friends</Link>.
          </p>
        </form>
        <Suspense fallback={null}><CircleInviteCard circleId={id} /></Suspense>
        <form action={renameGroup.bind(null, id)} className={`${card} mt-4 flex gap-2`}>
          <input name="name" defaultValue={group.name} required maxLength={30} aria-label="Circle name" className={input} />
          <button type="submit" className="h-12 shrink-0 rounded-xl border border-[var(--border)] px-5 font-medium">Rename</button>
        </form>
        <details className="mt-4 text-center">
          <summary className="cursor-pointer text-sm font-medium text-[var(--muted)]">Delete this circle</summary>
          <form action={deleteGroup.bind(null, id)} className="mt-3">
            <p className="text-xs text-[var(--muted)]">Your friends stay friends, and any invite link for this circle stops working. Only the circle goes.</p>
            <button type="submit" className="mt-3 h-11 rounded-full border border-red-600 px-5 text-sm font-medium text-red-600">Yes, delete {group.name}</button>
          </form>
        </details>
      </>
    );
  }

  const tabs = (
    <div className="mt-4 flex items-center gap-1 self-start rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5 text-sm font-medium shadow-[var(--shadow)]">
      {(["feed", "board"] as const).map((t) => (
        <Link key={t} href={t === "feed" ? base : `${base}?tab=board`} className={`rounded-full px-4 py-1.5 ${tab === t ? "bg-[var(--fg)] text-[var(--bg)]" : "text-[var(--muted)]"}`}>
          {t === "feed" ? "Feed" : "Leaderboard"}
        </Link>
      ))}
    </div>
  );

  if (memberIds.length === 0) {
    return (
      <>
        {head}
        <div className={`${card} mt-5 text-center`}>
          <p className="font-display text-lg font-bold">An empty circle</p>
          <p className="mt-1 text-sm text-[var(--muted)]">Pick which friends belong in {group.name}.</p>
          <Link href={`${base}?edit=1`} className="mt-4 inline-block rounded-full bg-[var(--brand)] px-5 py-2 text-sm font-semibold text-[var(--brand-ink)]">Add friends</Link>
        </div>
      </>
    );
  }

  if (tab === "board") {
    const { data: prof } = await supabase.from("profiles").select("handle,display_name,avatar_url").eq("id", user.id).maybeSingle();
    if (!prof) redirect("/onboarding");
    const me = { id: user.id, handle: prof.handle as string, displayName: prof.display_name as string, avatarUrl: (prof.avatar_url as string | null) ?? null };
    const { boards, friendCount } = await loadLeaderboard(supabase, me, range, new Set(memberIds), await viewerTz());
    const meta = LB_CATEGORIES.find((c) => c.id === cat)!;
    const href = (c: LbCategory, r: LbRange) => `${base}?tab=board&cat=${c}&range=${r}`;
    return (
      <>
        {head}
        {tabs}
        <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {LB_CATEGORIES.map((c) => (
            <Link key={c.id} href={href(c.id, range)} scroll={false} aria-current={c.id === cat ? "true" : undefined}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${c.id === cat ? "border-transparent bg-[var(--brand)] text-[var(--brand-ink)]" : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]"}`}>
              {c.source ? <ProviderIcon source={c.source} className="size-4" /> : <span aria-hidden>{c.emoji}</span>} {c.label}
            </Link>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-1 self-start rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs font-medium shadow-[var(--shadow)]">
          {LB_RANGES.map((r) => (
            <Link key={r.id} href={href(cat, r.id)} scroll={false} className={`rounded-full px-3 py-1 ${range === r.id ? "bg-[var(--fg)] text-[var(--bg)]" : "text-[var(--muted)]"}`}>{r.label}</Link>
          ))}
        </div>
        <Board key={`${cat}-${range}`} rows={boards[cat]} unit={lbUnit(cat, range)} counts={meta.counts} windowLabel={range === "today" ? "today" : range === "all" ? "so far" : `this ${range}`} emoji={meta.emoji} source={meta.source} friendCount={friendCount} />
      </>
    );
  }

  const posts = await loadPosts(supabase, user.id, { userIds: memberIds });
  const now = currentTime();
  const liveIds = new Set(livePosts(posts, now, user.id).map((p) => p.id));
  return (
    <>
      {head}
      {tabs}
      <div className="mt-4 flex flex-col gap-4">
        <LiveNow posts={posts} now={now} myId={user.id} />
        {posts.length === 0 && <p className={`${card} text-center text-sm text-[var(--muted)]`}>Nothing from this circle yet. When these friends do something, it shows up here.</p>}
        {groupPosts(posts.filter((p) => !liveIds.has(p.id))).map((e, i) =>
          e.type === "group" ? (
            <PostGroup key={e.key} posts={e.posts} now={now} index={i} isMe={false} viewerId={user.id} />
          ) : (
            <PostCard key={e.post.id} post={e.post} now={now} index={i} isMe={false} viewerId={user.id} />
          ),
        )}
      </div>
    </>
  );
}
