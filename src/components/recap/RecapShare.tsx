"use client";

import { useState } from "react";

export interface ShareData {
  name: string;
  handle: string;
  label: string;
  lines: { big: string; small: string }[];
}

import { SITE_HOST as SITE } from "@/lib/site";

/** Draws the card onto a canvas and shares/downloads it as a PNG; no external service involved. */
export async function shareCard(data: ShareData): Promise<void> {
  {
    const W = 1080, H = 1350;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const x = c.getContext("2d")!;
    const g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#ff7a45"); g.addColorStop(1, "#ff4a2b");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = "rgba(255,255,255,0.12)";
    x.beginPath(); x.arc(W - 120, 140, 320, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(80, H - 60, 260, 0, Math.PI * 2); x.fill();
    const font = "system-ui, -apple-system, 'Segoe UI', sans-serif";
    x.fillStyle = "#fff"; x.textBaseline = "alphabetic";
    x.font = `700 44px ${font}`; x.fillText("tap", 80, 120);
    x.font = `500 38px ${font}`; x.globalAlpha = 0.85;
    x.fillText(data.label.toUpperCase(), 80, 220); x.globalAlpha = 1;
    x.font = `800 84px ${font}`; x.fillText(data.name.slice(0, 22), 80, 320);
    x.font = `500 38px ${font}`; x.globalAlpha = 0.85; x.fillText(`@${data.handle}`, 80, 375); x.globalAlpha = 1;
    let y = 520;
    for (const l of data.lines.slice(0, 5)) {
      x.font = `800 92px ${font}`; x.fillText(l.big.slice(0, 20), 80, y);
      x.font = `500 36px ${font}`; x.globalAlpha = 0.9; x.fillText(l.small.slice(0, 44), 80, y + 56); x.globalAlpha = 1;
      y += 170;
    }
    x.font = `600 32px ${font}`; x.globalAlpha = 0.85; x.fillText(`${SITE}/invite/${data.handle}`, 80, H - 70); x.globalAlpha = 1;

    const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/png"));
    if (blob) {
      const file = new File([blob], `tapcap-${data.handle}.png`, { type: "image/png" });
      try {
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: "My TapCap", text: `My TapCap on Tap. Join me: https://${SITE}/invite/${data.handle}` });
          return;
        }
      } catch {
        // cancelled; fall through to download
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  }

}

export function RecapShare({ data }: { data: ShareData }) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  async function go() {
    setState("busy");
    await shareCard(data);
    setState("done");
    setTimeout(() => setState("idle"), 1800);
  }

  return (
    <button
      type="button"
      onClick={go}
      disabled={state === "busy"}
      className="h-9 rounded-full bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--brand-ink)] transition-transform hover:scale-[1.04] active:scale-95 disabled:opacity-60"
    >
      {state === "done" ? "Saved ✓" : state === "busy" ? "Making card…" : "Share card"}
    </button>
  );
}
