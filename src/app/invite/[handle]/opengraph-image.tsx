import { ImageResponse } from "next/og";
import { createServerClient } from "@supabase/ssr";
import { invitePreview } from "@/lib/social/discovery";
import { supabaseConfig } from "@/lib/supabase/server";
import { LOGO_DATA_URI as logo } from "@/lib/og-logo";

export const alt = "You're invited to Tap";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Link preview for invite links: name, handle and branding only. Never any activity. */
export default async function Image({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  let name = "A friend";
  let at = "";
  try {
    const { url, key } = supabaseConfig();
    // Anonymous client: the invite_preview RPC is public, and nothing here depends on a session.
    const sb = createServerClient(url, key, { cookies: { getAll: () => [], setAll() {} } });
    const who = await invitePreview(sb, handle);
    if (who) { name = who.displayName; at = `@${who.handle}`; }
  } catch {}
  const initial = (name.trim()[0] ?? "T").toUpperCase();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #ff7a45, #ff4a2b)", color: "white", fontFamily: "sans-serif" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo && <img src={logo} width={64} height={64} alt="" style={{ position: "absolute", top: 40, left: 48, borderRadius: 18, border: "3px solid rgba(255,255,255,0.92)" }} />}
        <div style={{ display: "flex", width: 168, height: 168, borderRadius: 84, background: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center", fontSize: 88, fontWeight: 800 }}>{initial}</div>
        <div style={{ display: "flex", marginTop: 36, fontSize: 68, fontWeight: 800, textAlign: "center", maxWidth: 1000 }}>{name.slice(0, 40)} invited you</div>
        {at && <div style={{ display: "flex", marginTop: 8, fontSize: 34, opacity: 0.85 }}>{at}</div>}
        <div style={{ display: "flex", marginTop: 44, fontSize: 38, fontWeight: 700 }}>Join them on Tap</div>
        <div style={{ display: "flex", marginTop: 10, fontSize: 28, opacity: 0.85 }}>Your friends, live in one calm feed</div>
      </div>
    ),
    size,
  );
}
