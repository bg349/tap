import { SITE_HOST } from "@/lib/site";
import { fit, hash, rng, rr, wrap } from "@/lib/tapcap/layouts";
import type { FirstMonthData } from "./build";

const W = 1080, H = 1920, PAD = 88;
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";
// Fixed, keepsake look: Tap's own colours, deliberately not seasonal like TapCap.
const BG0 = "#160b26", BG1 = "#3d1657", ACCENT = "#ff7a45", SOFT = "#ffd9c2";

type Ctx = CanvasRenderingContext2D;

function stat(x: Ctx, px: number, py: number, w: number, big: string, small: string) {
  x.fillStyle = "rgba(255,255,255,0.09)"; rr(x, px, py, w, 210, 36); x.fill();
  x.textAlign = "center";
  x.fillStyle = "#fff"; x.font = `800 92px ${FONT}`; x.fillText(big, px + w / 2, py + 108);
  x.fillStyle = SOFT; x.font = `600 30px ${FONT}`; x.fillText(small.toUpperCase(), px + w / 2, py + 165);
}

/** Draws the 9:16 first-month picture (1080x1920). Pure canvas; nothing leaves the device. */
export function renderFirstMonth(x: Ctx, d: FirstMonthData) {
  x.textBaseline = "alphabetic";
  const bg = x.createLinearGradient(0, 0, W * 0.6, H);
  bg.addColorStop(0, BG0); bg.addColorStop(1, BG1);
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W * 0.8, 260, 0, W * 0.8, 260, 800);
  glow.addColorStop(0, `${ACCENT}44`); glow.addColorStop(1, `${ACCENT}00`);
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  // A few soft confetti dots, seeded by the handle so every card is a little different.
  const r = rng(hash(`${d.handle}|${d.start}`));
  // Kept to the top-right glow and the bottom edge so they never sit behind text.
  for (let i = 0; i < 18; i++) {
    const top = r() < 0.5;
    const cx = top ? 640 + r() * 420 : r() * W, cy = top ? 40 + r() * 330 : 1640 + r() * 250;
    x.globalAlpha = 0.12 + r() * 0.2; x.fillStyle = r() > 0.5 ? ACCENT : SOFT;
    x.beginPath(); x.arc(cx, cy, 5 + r() * 14, 0, Math.PI * 2); x.fill();
  }
  x.globalAlpha = 1;

  // Header
  x.textAlign = "left"; x.fillStyle = "#fff"; x.font = `800 54px ${FONT}`; x.fillText("tap", PAD, 150);
  x.fillStyle = ACCENT; x.beginPath(); x.arc(PAD + 92, 134, 9, 0, Math.PI * 2); x.fill();
  x.fillStyle = SOFT; x.font = `800 34px ${FONT}`; x.fillText(d.label, PAD, 262);
  x.fillStyle = "#fff"; x.font = `700 46px ${FONT}`; x.fillText(fit(x, d.name, W - PAD * 2), PAD, 332);
  x.globalAlpha = 0.7; x.font = `500 34px ${FONT}`; x.fillText(`@${d.handle}`, PAD, 382); x.globalAlpha = 1;

  // The one line
  const size = d.line.length > 34 ? 96 : 112;
  x.fillStyle = "#fff"; x.font = `700 ${size}px ${SERIF}`;
  const lines = wrap(x, d.line, 800, 4);
  let y = 560;
  for (const l of lines) { x.fillText(l, PAD, y); y += size * 1.18; }
  x.fillStyle = SOFT; x.font = `500 42px ${FONT}`;
  for (const l of wrap(x, d.sub, W - PAD * 2, 2)) { x.fillText(l, PAD, y + 18); y += 56; }
  y = Math.max(y + 70, 900);

  // Numbers
  const gap = 24, tw = (W - PAD * 2 - gap * 2) / 3;
  stat(x, PAD, y, tw, String(d.taps), d.taps === 1 ? "tap" : "taps");
  stat(x, PAD + tw + gap, y, tw, String(d.activeDays), d.activeDays === 1 ? "day" : "days");
  stat(x, PAD + (tw + gap) * 2, y, tw, String(d.apps), d.apps === 1 ? "app" : "apps");
  y += 210 + 80;

  // One square per day of the window: brighter = busier. Quiet months stay charming, busy ones glow.
  x.textAlign = "left"; x.fillStyle = SOFT; x.font = `700 30px ${FONT}`;
  x.fillText(d.best && d.tier !== "tiny" ? `BUSIEST DAY · ${d.best.n} TAP${d.best.n === 1 ? "" : "S"}` : d.tier === "tiny" ? "YOUR FIRST DAYS" : "YOUR DAYS", PAD, y);
  y += 36;
  const cols = 10, cell = (W - PAD * 2 - 12 * (cols - 1)) / cols;
  const max = Math.max(1, ...d.days.map((q) => q.n));
  d.days.forEach((q, i) => {
    const cx = PAD + (i % cols) * (cell + 12), cy = y + Math.floor(i / cols) * (cell + 12);
    if (q.n === 0) { x.fillStyle = "rgba(255,255,255,0.08)"; }
    else { x.fillStyle = ACCENT; x.globalAlpha = 0.35 + 0.65 * (q.n / max); }
    rr(x, cx, cy, cell, cell, 16); x.fill(); x.globalAlpha = 1;
  });
  y += Math.ceil(d.days.length / cols) * (cell + 12) + 56;

  // Apps
  if (d.sources.length) {
    x.font = `700 32px ${FONT}`;
    let px = PAD, py = y;
    for (const s of d.sources) {
      const t = `${s.label} ${s.n}`, w = x.measureText(t).width + 80;
      if (px + w > W - PAD) { px = PAD; py += 84; }
      x.fillStyle = "rgba(255,255,255,0.1)"; rr(x, px, py, w, 64, 32); x.fill();
      x.fillStyle = s.color; x.beginPath(); x.arc(px + 32, py + 32, 11, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#fff"; x.fillText(t, px + 56, py + 43);
      px += w + 14;
    }
  }

  // Footer
  x.textAlign = "center"; x.fillStyle = "#fff"; x.globalAlpha = 0.9; x.font = `600 34px ${FONT}`;
  x.fillText(`${SITE_HOST}/invite/${d.handle}`, W / 2, H - 120);
  x.globalAlpha = 1;
}

export function drawFirstMonth(d: FirstMonthData): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  renderFirstMonth(c.getContext("2d")!, d);
  return c;
}

/** Same sharing behaviour as TapCap: share sheet with the file, else open the PNG, else download. */
export async function saveFirstMonth(d: FirstMonthData): Promise<"shared" | "saved" | "failed"> {
  try { await document.fonts?.ready; } catch {}
  let blob: Blob | null = null;
  try { blob = await new Promise<Blob | null>((r) => drawFirstMonth(d).toBlob(r, "image/png")); } catch { blob = null; }
  if (!blob) return "failed";
  const file = new File([blob], `tap-first-month-${d.handle}.png`, { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "My first month on Tap", text: `My first month on Tap. Join me: https://${SITE_HOST}/invite/${d.handle}` });
      return "shared";
    }
  } catch (e) {
    if ((e as Error)?.name === "AbortError") return "failed";
  }
  const url = URL.createObjectURL(blob);
  if (window.open(url, "_blank")) { setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000); return "saved"; }
  const a = document.createElement("a");
  a.href = url; a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "saved";
}
