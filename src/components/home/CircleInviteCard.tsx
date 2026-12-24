import QRCode from "qrcode";
import { headers } from "next/headers";
import { ShareActions } from "@/components/social/ShareActions";
import { card } from "@/components/ui";
import { createCircleInvite, revokeCircleInvite } from "@/lib/social/group-actions";
import { loadInvite } from "@/lib/social/circle-invites";
import { createClient } from "@/lib/supabase/server";

const small = "h-10 rounded-full border border-[var(--border)] px-4 text-sm font-medium";

/** Owner-only: create, share, regenerate or turn off the circle's invite link. */
export async function CircleInviteCard({ circleId }: { circleId: string }) {
  const invite = await loadInvite(await createClient(), circleId);
  const active = invite && !invite.expired ? invite : null;
  const make = createCircleInvite.bind(null, circleId);

  let url = "";
  let svg = "";
  if (active) {
    const h = await headers();
    const origin =
      process.env.NEXT_PUBLIC_SITE_URL ??
      `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
    url = `${origin}/circle/${active.token}`;
    svg = await QRCode.toString(url, { type: "svg", margin: 1, width: 160, color: { dark: "#111111", light: "#ffffff" } });
  }

  return (
    <section className={`${card} mt-4`}>
      <h2 className="font-display text-lg font-bold">Invite by link</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Anyone with the link can ask to join. They&apos;ll send you a friend request, and join this circle when you accept it.
        Unlike the rest of the circle, <b>people who join this way know the circle exists</b> and who invited them.
      </p>
      {active ? (
        <>
          <div className="mt-4 flex justify-center">
            <div role="img" aria-label="QR code for the circle invite" className="size-40 overflow-hidden rounded-2xl border border-[var(--border)] bg-white p-1 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
          <p className="mt-2 text-center text-xs text-[var(--muted)]">
            {active.expiresAt ? `Expires ${new Date(active.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "Never expires"}
          </p>
          <div className="mt-3"><ShareActions url={url} /></div>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <form action={make} className="flex items-center gap-2">
              <select name="days" defaultValue="7" aria-label="Expires after" className="h-10 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-base">
                <option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option><option value="never">No expiry</option>
              </select>
              <button type="submit" className={small}>New link</button>
            </form>
            <form action={revokeCircleInvite.bind(null, circleId)}>
              <button type="submit" className={`${small} text-red-600`}>Turn off</button>
            </form>
          </div>
          <p className="mt-2 text-center text-xs text-[var(--muted)]">A new link stops the old one working. Turning off also cancels anyone still waiting.</p>
        </>
      ) : (
        <form action={make} className="mt-4 flex items-center gap-2">
          <select name="days" defaultValue="7" aria-label="Expires after" className="h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-base">
            <option value="1">Expires in 1 day</option><option value="7">Expires in 7 days</option><option value="30">Expires in 30 days</option><option value="never">Never expires</option>
          </select>
          <button type="submit" className="h-12 shrink-0 rounded-xl bg-[var(--brand)] px-5 font-semibold text-[var(--brand-ink)]">Create link</button>
        </form>
      )}
    </section>
  );
}
