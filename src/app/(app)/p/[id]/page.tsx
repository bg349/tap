import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PostCard } from "@/components/feed/PostCard";
import { card } from "@/components/ui";
import { loadPosts } from "@/lib/feed/queries";
import { currentTime } from "@/lib/feed/time";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Post · Tap", robots: { index: false } };

/** One post with its thread open, so a reply from a notification lands exactly where the conversation is. */
export default function PostPage(props: PageProps<"/p/[id]">) {
  return (
    <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 py-8 sm:py-12">
      <Link href="/notifications" className="hit mb-4 inline-block text-sm font-medium text-[var(--muted)] underline-offset-4 hover:underline">← Back</Link>
      <Suspense fallback={<div className={`${card} h-64 animate-pulse`} />}>
        <Content params={props.params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: { params: PageProps<"/p/[id]">["params"] }) {
  const user = await getUser();
  if (!user) redirect("/login");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  // Row-level security decides whether this person may see the post at all.
  const [post] = await loadPosts(supabase, user.id, { itemId: id, limit: 1 });
  if (!post) {
    return (
      <div className={`${card} text-center`}>
        <p className="font-display text-lg font-bold">That post isn&apos;t available</p>
        <p className="mt-1 text-sm text-[var(--muted)]">It may have been deleted, or it is no longer shared with you.</p>
      </div>
    );
  }
  return <PostCard post={post} now={currentTime()} isMe={post.author.id === user.id} viewerId={user.id} openThread />;
}
