import Link from "next/link";
import type { Relation } from "@/lib/social/queries";

/** One line for someone who opened an invite link while already a member, saying what the link means for them right now. */
export function InvitedNote({ relation, name }: { relation: Relation["state"]; name: string }) {
  const first = name.split(" ")[0];
  const text =
    relation === "self" ? <>This is your own invite link. <Link href="/invite" className="font-semibold underline underline-offset-4">Share it with a friend</Link>.</>
    : relation === "friends" ? <>You&apos;re already friends with {first}. No need to join again.</>
    : relation === "sent" ? <>You already asked {first} to be friends. They&apos;ll see your request next time they open Tap.</>
    : relation === "received" ? <>{first} asked to be your friend. Accept to see each other&apos;s activity.</>
    : <>{first} invited you to Tap. You&apos;re already in, so just add them.</>;
  return <p role="status" className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm">{text}</p>;
}
