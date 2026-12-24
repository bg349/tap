import { SITE_HOST } from "@/lib/site";
import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import * as webpush from "web-push";
import { ensureVapid } from "@/lib/push/vapid";
import { joinInPhrase, tapBackPhrase } from "@/lib/notifications/join";
import { milestoneFor } from "@/lib/tapcap/number";

export const maxDuration = 30;

interface Target {
  type: "friend_request" | "friend_accepted" | "reaction" | "comment" | "join_in" | "join_back" | "tapcap";
  actor_name: string;
  emoji: string | null;
  item_title: string | null;
  detail: string | null;
  endpoint: string;
  p256dh: string;
  auth: string;
}

type Merge = { kind: "reaction" | "comment"; who: string; item: string; emoji?: string; text?: string };
interface Message { title: string; body: string; url: string; group?: string; merge?: Merge }

/**
 * What the lock screen says. Reactions and comments on the same post share a `group` tag, and the
 * service worker folds them into one alert ("Ana and 2 others reacted") instead of one per tap.
 * `id` is the notification's id: /n/<id> opens exactly the post or profile it is about.
 */
function message(t: Target, id: string): Message {
  const who = t.actor_name || "Someone";
  const item = t.item_title ? `“${t.item_title.slice(0, 60)}”` : "your tap";
  switch (t.type) {
    case "friend_request": return { title: `${who} wants to be friends`, body: "Tap to accept or decline.", url: "/notifications" };
    case "friend_accepted": return { title: `${who} is now your friend`, body: "See what they're up to.", url: `/n/${id}` };
    case "reaction":
      return { title: `${who} reacted ${t.emoji ?? ""}`.trim(), body: `to ${item}`, url: `/n/${id}`, group: t.item_title ? `reaction:${t.item_title}` : undefined, merge: { kind: "reaction", who, item, emoji: t.emoji ?? "" } };
    case "tapcap": {
      const ms = /^milestone:(\d+)$/.exec(t.detail ?? "");
      const m = ms ? milestoneFor(Number(ms[1])) : null;
      return m
        ? { title: `TapCap No. ${m.n}: ${m.label} ${m.emoji}`, body: `${m.blurb} Come see today's.`, url: "/tapcap" }
        : { title: "Your TapCap is ready", body: "See your day in a card and share it with friends.", url: "/tapcap" };
    }
    case "join_in": return { title: `${who} ${joinInPhrase(t.detail)}`, body: "Tap to see.", url: "/notifications" };
    case "join_back": return { title: `${who} tapped back`, body: "You're on!", url: "/notifications" };
    default: {
      const text = t.detail ? `“${t.detail.slice(0, 120)}”` : `on ${item}`;
      return { title: `${who} commented on ${item}`.slice(0, 90), body: text, url: `/n/${id}`, group: t.item_title ? `comment:${t.item_title}` : undefined, merge: { kind: "comment", who, item, text } };
    }
  }
}

/** Called by the database (pg_net) whenever a notification is created. Secret-protected. */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || given.length !== want.length || !timingSafeEqual(given, want)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "not configured" }, { status: 500 });

  const body = (await req.json().catch(() => null)) as { id?: string } | null;
  if (!body?.id || !/^[0-9a-f-]{36}$/i.test(body.id)) return NextResponse.json({ error: "bad request" }, { status: 400 });

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("push_targets", { p_secret: secret, p_id: body.id });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const targets = (data ?? []) as Target[];

  const vapid = await ensureVapid(db, secret);
  if (!vapid) return NextResponse.json({ error: "no keys" }, { status: 500 });
  webpush.setVapidDetails(`mailto:noreply@${SITE_HOST}`, vapid.public_key, vapid.private_key);
  let sent = 0;
  await Promise.all(
    targets.map(async (t) => {
      const m = message(t, body.id!);
      try {
        await webpush.sendNotification(
          { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
          JSON.stringify({ ...m, tag: m.group ?? `${t.type}-${body.id}` }),
          { TTL: 60 * 60 * 24, urgency: "normal" },
        );
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.rpc("push_remove", { p_secret: secret, p_endpoint: t.endpoint });
      }
    }),
  );
  return NextResponse.json({ sent, devices: targets.length });
}
