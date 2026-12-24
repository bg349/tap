import { ImageResponse } from "next/og";
import { LOGO_DATA_URI as logo } from "@/lib/og-logo";

export const alt = "Tap — see what your friends are up to";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Link preview for the home page: brand, one line of what Tap is, nothing personal. */
export default async function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #ff7a45, #ff4a2b)", color: "white", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo && <img src={logo} width={132} height={132} alt="" style={{ borderRadius: 34, border: "6px solid rgba(255,255,255,0.92)" }} />}
          <div style={{ display: "flex", marginLeft: 32, fontSize: 132, fontWeight: 800, letterSpacing: -4 }}>tap</div>
        </div>
        <div style={{ display: "flex", marginTop: 52, fontSize: 56, fontWeight: 800, textAlign: "center", maxWidth: 980 }}>See what your friends are up to</div>
        <div style={{ display: "flex", marginTop: 18, fontSize: 32, opacity: 0.9, textAlign: "center", maxWidth: 900 }}>Playing, listening and watching, in one calm feed.</div>
      </div>
    ),
    size,
  );
}
