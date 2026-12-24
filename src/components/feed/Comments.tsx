"use client";

import { createBrowserClient } from "@supabase/ssr";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { COMMENT_MAX } from "@/lib/social/comment-limits";
import { addComment, deleteComment } from "@/lib/social/comments";
import { currentTime, timeAgo } from "@/lib/feed/time";
import { ReportButton } from "./ReportButton";
import { Avatar } from "./Avatar";

type Comment = { id: string; user_id: string; body: string; created_at: string; handle: string; displayName: string; avatarUrl: string | null };

interface Row {
  id: string;
  user_id: string;
  body: string;
  created_at: string;
  profiles: { handle: string; display_name: string; avatar_url: string | null } | null;
}

const SELECT = "id,user_id,body,created_at,profiles!comments_user_id_fkey(handle,display_name,avatar_url)";
const toComment = (r: Row): Comment => ({
  id: r.id,
  user_id: r.user_id,
  body: r.body,
  created_at: r.created_at,
  handle: r.profiles?.handle ?? "unknown",
  displayName: r.profiles?.display_name ?? "Someone",
  avatarUrl: r.profiles?.avatar_url ?? null,
});

/** Comment button plus a short thread under a card. Loads and goes live only once opened. */
export function Comments({ itemId, ownerId, viewerId, initialCount, latest, startOpen = false }: { itemId: string; ownerId: string; viewerId: string; initialCount: number; latest?: { name: string; body: string } | null; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [items, setItems] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState<{ id: string; body: string; at: number }[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [, start] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);
  const client = useRef<ReturnType<typeof createBrowserClient> | null>(null);
  const shownSending = sending.filter((c) => !items?.some((i) => i.user_id === viewerId && i.body === c.body && Date.parse(i.created_at) >= c.at - 60_000));
  const count = (items ? items.length : initialCount) + shownSending.length;

  const getClient = useCallback(() => {
    if (client.current) return client.current;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return null;
    client.current = createBrowserClient(url, key);
    return client.current;
  }, []);

  const load = useCallback(async (clearSending?: string) => {
    const sb = getClient();
    if (!sb) return;
    const { data, error: err } = await sb.from("comments").select(SELECT).eq("item_id", itemId).order("created_at", { ascending: true }).limit(100);
    if (err) { setLoadFailed(true); return; }
    setLoadFailed(false);
    setItems(((data ?? []) as unknown as Row[]).map(toComment));
    // Same tick as the list, so the "sending" copy never shows next to the real one.
    if (clearSending) setSending((s) => s.filter((x) => x.id !== clearSending));
  }, [getClient, itemId]);

  useEffect(() => {
    if (!open) return;
    const sb = getClient();
    if (!sb) return;
    queueMicrotask(() => void load());
    const channel = sb
      .channel(`comments-${itemId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments", filter: `item_id=eq.${itemId}` }, () => void load())
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [open, itemId, getClient, load]);

  // Auto-grow the box up to about five lines.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text, open]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setError(null);
    // Show it at once. If it is refused, take it back out and put the words back in the box.
    const temp = { id: `sending-${Date.now()}-${Math.random()}`, body, at: Date.now() };
    setSending((s) => [...s, temp]);
    setText("");
    start(async () => {
      let res: { error?: string };
      try { res = await addComment(itemId, body); } catch { res = { error: "No connection. Your comment is still in the box." }; }
      if (res.error) {
        setError(res.error);
        setText((cur) => (cur.trim() ? cur : body));
        setSending((s) => s.filter((x) => x.id !== temp.id));
        return;
      }
      await load(temp.id);
      setSending((s) => s.filter((x) => x.id !== temp.id));
    });
  }

  function remove(id: string) {
    const before = items;
    setItems((cur) => cur?.filter((c) => c.id !== id) ?? cur);
    start(async () => {
      let res: { error?: string };
      try { res = await deleteComment(id); } catch { res = { error: "No connection. That comment wasn't deleted." }; }
      if (res.error) { setError(res.error); setItems(before); }
      await load();
    });
  }

  const now = currentTime();
  return (
    <div className="mt-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)]"
      >
        <span aria-hidden>💬</span>
        {count > 0 ? `${count} ${count === 1 ? "comment" : "comments"}` : "Comment"}
      </button>
      {!open && latest && count > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-1 block w-full truncate rounded-xl bg-[var(--surface-2)] px-3 py-2 text-left text-sm"
        >
          <span className="font-semibold">{latest.name.split(" ")[0]}</span> <span className="text-[var(--muted)]">{latest.body}</span>
          <span className="sr-only"> (latest comment, open the thread to reply)</span>
        </button>
      )}
      {open && (
        <div className="mt-2 space-y-3 border-t border-[var(--border)] pt-3">
          {items === null && !loadFailed && <p className="text-sm text-[var(--muted)]">Loading…</p>}
          {loadFailed && (
            <p role="alert" className="text-sm text-[var(--brand-text)]">
              Couldn&apos;t load comments.{" "}
              <button type="button" onClick={() => void load()} className="font-semibold underline">Try again</button>
            </p>
          )}
          {items?.length === 0 && shownSending.length === 0 && <p className="text-sm text-[var(--muted)]">No comments yet. Say something nice.</p>}
          {items?.map((c) => (
            <div key={c.id} className="flex gap-2.5">
              <Link href={`/u/${c.handle}`} aria-label={c.displayName}>
                <Avatar name={c.displayName} src={c.avatarUrl} size={28} />
              </Link>
              <div className="min-w-0 flex-1 text-sm leading-snug [overflow-wrap:anywhere]">
                <p>
                  <Link href={`/u/${c.handle}`} className="font-semibold hover:underline">{c.displayName}</Link>{" "}
                  <span className="text-xs text-[var(--muted)]">@{c.handle} · {timeAgo(c.created_at, now)}</span>
                </p>
                <p className="mt-0.5 whitespace-pre-wrap break-words">{c.body}</p>
              </div>
              {c.user_id !== viewerId && <ReportButton userId={c.user_id} commentId={c.id} />}
              {(c.user_id === viewerId || ownerId === viewerId) && (
                <button
                  type="button"
                  onClick={() => remove(c.id)}
                  aria-label={`Delete comment by ${c.displayName}`}
                  className="h-7 shrink-0 rounded-full px-2 text-xs text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
                >
                  Delete
                </button>
              )}
            </div>
          ))}
          {shownSending.map((c) => (
            <div key={c.id} className="flex gap-2.5 opacity-60">
              <Avatar name="You" src={null} size={28} />
              <div className="min-w-0 flex-1 text-sm leading-snug [overflow-wrap:anywhere]">
                <p><span className="font-semibold">You</span> <span className="text-xs text-[var(--muted)]">Sending…</span></p>
                <p className="mt-0.5 whitespace-pre-wrap break-words">{c.body}</p>
              </div>
            </div>
          ))}
          <form onSubmit={submit} className="flex items-end gap-2">
            <textarea
              value={text}
              ref={box}
              onChange={(e) => { setText(e.target.value.slice(0, COMMENT_MAX)); if (error) setError(null); }}
              // On phones the keyboard rises over the box: bring it back into view once it has.
              onFocus={(e) => { const el = e.currentTarget; setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 320); }}
              enterKeyHint="send"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }}
              rows={1}
              maxLength={COMMENT_MAX}
              aria-label="Add a comment"
              placeholder="Add a comment…"
              className="min-h-10 flex-1 resize-none rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-base outline-none focus:border-[var(--brand)]"
            />
            <button
              type="submit"
              disabled={!text.trim()}
              className="h-10 rounded-full bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--brand-ink)] disabled:opacity-40"
            >
              Post
            </button>
          </form>
          <div className="flex justify-between text-xs text-[var(--muted)]">
            <span role="alert" className="text-[var(--brand-text)]">{error}</span>
            {text.length > COMMENT_MAX - 100 && <span>{text.length}/{COMMENT_MAX}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
