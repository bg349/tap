import type { Story } from "@/lib/feed/stories";

/** Everything the PNG needs. Own activity only: built from the owner's own story slides, never friends'. */
export interface TapcapCardData {
  name: string;
  handle: string;
  /** YYYY-MM-DD; seeds the daily look so it is stable within a day. */
  day: string;
  taps: number;
  apps: number;
  breakdown: { label: string; n: number; unit?: string; color: string }[];
  highlights: { label: string; text: string }[];
  /** "TapCap #N" slot, filled from the person's TapCap count when available. */
  number?: number | null;
  /** Milestone badge text, e.g. "30-day streak". */
  milestone?: string | null;
}

const SITE = "tap-rouge-five.vercel.app";
const COLORS: Record<string, string> = {
  music: "#e8344e", chess: "#7fa650", film: "#00c46a", reddit: "#ff4500", duo: "#58cc02",
  github: "#8b7bf0", roblox: "#e2231a",
};

export function cardDataFromStory(story: Story, me: { name: string; handle: string }, day: string): TapcapCardData {
  const intro = story.slides[0];
  const taps = Number(/^\d+/.exec(intro?.big ?? "")?.[0] ?? 0);
  const apps = Number(/\d+/.exec(intro?.sub ?? "")?.[0] ?? intro?.breakdown?.length ?? 0);
  const breakdown = (intro?.breakdown ?? []).map((b) => ({ label: b.label, n: b.n, unit: b.unit, color: COLORS[b.key] ?? "#ff6a1a" }));
  const highlights = story.slides
    .slice(1)
    .filter((s) => s.id !== "streak")
    .map((s) => ({ label: s.label, text: [s.big, s.sub].filter(Boolean).join(" · ") }));
  const milestone = story.milestone ? `${story.milestone.emoji} ${story.milestone.label}` : null;
  return { name: me.name, handle: me.handle, day, taps, apps, breakdown, highlights, number: story.tapcapNo ?? null, milestone };
}

// ---- seeded variation -------------------------------------------------------
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** [bg top, bg bottom, accent, soft accent, ink on paper] */
const PALETTES: [string, string, string, string, string][] = [
  ["#1b1030", "#4a1d6b", "#ff7a45", "#ffd2b8", "#2a1633"],
  ["#06232b", "#0d5a5f", "#ffd166", "#bff5ee", "#06232b"],
  ["#2b0a14", "#7a1d2e", "#ffb347", "#ffd9c2", "#2b0a14"],
  ["#0c1a3a", "#1f4fb3", "#7df9c6", "#cfe0ff", "#0c1a3a"],
  ["#13251a", "#2f6b3c", "#f6e05e", "#d8f5c8", "#13251a"],
  ["#2a1a05", "#a4551a", "#fff0d4", "#ffe2b8", "#2a1a05"],
  ["#1d0f2e", "#c2417a", "#ffe066", "#ffd0e6", "#2a0f22"],
  ["#10131c", "#2d3550", "#ff6a3d", "#c9d3ff", "#10131c"],
];
type Motif = "rings" | "dots" | "stripes" | "waves" | "grid" | "burst";
const MOTIFS: Motif[] = ["rings", "dots", "stripes", "waves", "grid", "burst"];

export function cardLook(day: string, handle: string) {
  const r = rng(hash(`${day}|${handle}`));
  return {
    palette: PALETTES[Math.floor(r() * PALETTES.length)],
    motif: MOTIFS[Math.floor(r() * MOTIFS.length)],
    ticks: [48, 60, 72, 90][Math.floor(r() * 4)],
    dialStyle: Math.floor(r() * 3), // 0 round-cap arc, 1 segmented, 2 dotted
    tilt: (r() - 0.5) * 0.05,       // receipt tilt in radians
    flip: r() > 0.5,                // dial/number side
    sx: r(), sy: r(), sz: r(),
    r,
  };
}

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
type Ctx = CanvasRenderingContext2D;

function fit(x: Ctx, text: string, maxW: number): string {
  if (x.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && x.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
function rr(x: Ctx, px: number, py: number, w: number, h: number, r: number) {
  x.beginPath();
  x.moveTo(px + r, py);
  x.arcTo(px + w, py, px + w, py + h, r);
  x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r);
  x.arcTo(px, py, px + w, py, r);
  x.closePath();
}
function prettyDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const wd = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  const md = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${wd} · ${md}`.toUpperCase();
}

function motif(x: Ctx, W: number, H: number, L: ReturnType<typeof cardLook>) {
  const [, , acc, soft] = L.palette;
  x.save();
  x.globalAlpha = 0.12;
  x.strokeStyle = soft; x.fillStyle = soft; x.lineWidth = 3;
  const cx = W * (0.2 + L.sx * 0.6), cy = H * (0.1 + L.sy * 0.25);
  switch (L.motif) {
    case "rings":
      for (let i = 1; i <= 9; i++) { x.beginPath(); x.arc(cx, cy, i * 130, 0, Math.PI * 2); x.stroke(); }
      break;
    case "dots":
      for (let gx = 40; gx < W; gx += 60) for (let gy = 40; gy < H; gy += 60) { x.beginPath(); x.arc(gx, gy, 3 + ((gx * gy) % 3), 0, Math.PI * 2); x.fill(); }
      break;
    case "stripes":
      x.lineWidth = 36;
      for (let i = -H; i < W + H; i += 110) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H * 0.6, H); x.stroke(); }
      break;
    case "waves":
      for (let k = 0; k < 14; k++) {
        x.beginPath();
        for (let px = 0; px <= W; px += 20) {
          const py = 140 * k + 70 * Math.sin(px / 140 + k + L.sz * 6);
          if (px === 0) x.moveTo(px, py); else x.lineTo(px, py);
        }
        x.stroke();
      }
      break;
    case "grid":
      x.lineWidth = 2;
      for (let gx = 0; gx <= W; gx += 90) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke(); }
      for (let gy = 0; gy <= H; gy += 90) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); }
      break;
    case "burst":
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * 2400, cy + Math.sin(a) * 2400); x.stroke();
      }
      break;
  }
  x.restore();
  // soft accent glow
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, 700);
  g.addColorStop(0, `${acc}33`); g.addColorStop(1, `${acc}00`);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
}

/** Draws the 9:16 TapCap (1080x1920): dial hero, receipt reveal, index bars. Pure canvas, no external images. */
export function drawTapcapCard(data: TapcapCardData): HTMLCanvasElement {
  const W = 1080, H = 1920;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  const L = cardLook(data.day, data.handle);
  const [c1, c2, acc, soft, ink] = L.palette;
  x.textBaseline = "alphabetic";

  const bg = x.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, c1); bg.addColorStop(1, c2);
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  motif(x, W, H, L);

  // Header (below Instagram's top safe zone).
  const padX = 80;
  x.fillStyle = "#fff"; x.font = `800 56px ${FONT}`; x.textAlign = "left";
  x.fillText("tap", padX, 190);
  x.fillStyle = acc; x.beginPath(); x.arc(padX + x.measureText("tap").width + 14, 190, 8, 0, Math.PI * 2); x.fill();
  x.textAlign = "right"; x.fillStyle = soft; x.font = `700 34px ${FONT}`;
  x.fillText(prettyDay(data.day), W - padX, 190);
  x.textAlign = "left"; x.fillStyle = "#fff"; x.font = `800 64px ${FONT}`;
  x.fillText(fit(x, data.name, W - padX * 2), padX, 280);
  x.fillStyle = soft; x.font = `500 34px ${FONT}`; x.fillText(`@${data.handle}`, padX, 330);

  // Hero dial.
  const dcx = W / 2 + (L.flip ? -50 : 50), dcy = 640, R = 250;
  // Gentle curve so a quiet day (1-3 taps) still shows a visibly filled dial.
  const frac = Math.min(1, 0.2 + 0.8 * Math.sqrt(Math.min(1, data.taps / 30)));
  const start = -Math.PI / 2;
  x.save();
  x.fillStyle = "rgba(255,255,255,0.07)"; x.beginPath(); x.arc(dcx, dcy, R + 70, 0, Math.PI * 2); x.fill();
  for (let i = 0; i < L.ticks; i++) {
    const a = start + (i / L.ticks) * Math.PI * 2;
    const on = i / L.ticks <= frac;
    const long = i % 5 === 0;
    x.strokeStyle = on ? acc : "rgba(255,255,255,0.28)";
    x.lineWidth = long ? 6 : 3; x.lineCap = "round";
    const r1 = R + (long ? 58 : 48), r0 = R + 30;
    x.beginPath(); x.moveTo(dcx + Math.cos(a) * r0, dcy + Math.sin(a) * r0); x.lineTo(dcx + Math.cos(a) * r1, dcy + Math.sin(a) * r1); x.stroke();
  }
  x.lineWidth = 36; x.strokeStyle = "rgba(255,255,255,0.14)";
  x.beginPath(); x.arc(dcx, dcy, R - 10, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = acc; x.lineCap = L.dialStyle === 1 ? "butt" : "round";
  if (L.dialStyle === 1) x.setLineDash([22, 10]); else if (L.dialStyle === 2) x.setLineDash([1, 30]);
  x.beginPath(); x.arc(dcx, dcy, R - 10, start, start + Math.PI * 2 * frac); x.stroke();
  x.restore();
  x.textAlign = "center"; x.fillStyle = "#fff";
  const big = String(data.taps);
  x.font = `900 ${big.length > 2 ? 190 : 250}px ${FONT}`;
  x.fillText(big, dcx, dcy + 70);
  x.font = `700 40px ${FONT}`; x.fillStyle = soft;
  x.fillText(data.taps === 1 ? "TAP TODAY" : "TAPS TODAY", dcx, dcy + 135);
  x.font = `500 30px ${FONT}`; x.globalAlpha = 0.8;
  x.fillText(`across ${data.apps} app${data.apps === 1 ? "" : "s"}`, dcx, dcy + 180); x.globalAlpha = 1;

  // Number + milestone slot.
  const by = 1000;
  x.textAlign = "left";
  const pill = (text: string, fill: string, color: string, px: number) => {
    x.font = `800 32px ${FONT}`;
    const w = x.measureText(text).width + 56;
    x.fillStyle = fill; rr(x, px, by - 46, w, 66, 33); x.fill();
    x.fillStyle = color; x.fillText(text, px + 28, by);
    return px + w + 16;
  };
  let px = padX;
  if (data.number) px = pill(`TapCap #${data.number}`, acc, ink, px);
  if (data.milestone) pill(data.milestone.slice(0, 30), "rgba(255,255,255,0.16)", "#fff", px);

  // Receipt reveal.
  const rx = padX, ry = 1040, rw = W - padX * 2;
  // Quiet day: no highlight slides, so list what you did per app instead of an empty receipt.
  const rows = (data.highlights.length ? data.highlights : data.breakdown.map((b) => ({ label: b.label, text: `${b.n}${b.unit ? ` ${b.unit}` : ""}` }))).slice(0, 4);
  const rh = 120 + Math.max(1, rows.length) * 62 + 40;
  x.save();
  x.translate(rx + rw / 2, ry + rh / 2); x.rotate(L.tilt); x.translate(-(rx + rw / 2), -(ry + rh / 2));
  x.shadowColor = "rgba(0,0,0,0.35)"; x.shadowBlur = 40; x.shadowOffsetY = 18;
  x.fillStyle = "#fbf7ef"; rr(x, rx, ry, rw, rh, 28); x.fill();
  x.shadowColor = "transparent";
  // zig-zag bottom edge
  x.fillStyle = c2;
  for (let i = 0; i < rw; i += 28) { x.beginPath(); x.moveTo(rx + i, ry + rh + 1); x.lineTo(rx + i + 14, ry + rh - 14); x.lineTo(rx + i + 28, ry + rh + 1); x.closePath(); x.fill(); }
  x.fillStyle = ink; x.textAlign = "left"; x.font = `800 30px ${FONT}`;
  x.fillText("TODAY'S RECEIPT", rx + 44, ry + 70);
  x.textAlign = "right"; x.font = `600 26px ${FONT}`; x.globalAlpha = 0.6;
  x.fillText(`${data.taps} TAPS`, rx + rw - 44, ry + 70); x.globalAlpha = 1;
  x.strokeStyle = ink; x.globalAlpha = 0.25; x.lineWidth = 3; x.setLineDash([10, 8]);
  x.beginPath(); x.moveTo(rx + 44, ry + 100); x.lineTo(rx + rw - 44, ry + 100); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
  let ly = ry + 160;
  if (!rows.length) {
    x.textAlign = "left"; x.font = `600 32px ${FONT}`; x.fillStyle = ink;
    x.fillText("A quiet, simple day.", rx + 44, ly);
  }
  for (const h of rows) {
    x.textAlign = "left"; x.fillStyle = ink; x.font = `800 32px ${FONT}`;
    const lw = x.measureText(h.label).width;
    x.fillText(h.label, rx + 44, ly);
    x.font = `600 30px ${FONT}`;
    const text = fit(x, h.text, rw - 88 - lw - 24);
    x.textAlign = "right"; x.fillText(text, rx + rw - 44, ly);
    x.globalAlpha = 0.3; x.setLineDash([2, 10]); x.lineWidth = 3; x.strokeStyle = ink; x.lineCap = "round";
    x.beginPath(); x.moveTo(rx + 44 + lw + 14, ly - 8); x.lineTo(rx + rw - 44 - x.measureText(text).width - 14, ly - 8); x.stroke();
    x.setLineDash([]); x.globalAlpha = 1;
    ly += 62;
  }
  x.restore();

  // Index bars (by app).
  const items = data.breakdown.slice(0, 5);
  let iy = ry + rh + 110;
  x.textAlign = "left"; x.fillStyle = soft; x.font = `800 28px ${FONT}`;
  x.fillText("INDEX", padX, iy - 28);
  const max = Math.max(1, ...items.map((b) => b.n));
  const barH = 30, gap = 62;
  for (const b of items) {
    x.fillStyle = "#fff"; x.font = `700 30px ${FONT}`; x.textAlign = "left";
    x.fillText(fit(x, b.label, 210), padX, iy + 24);
    x.fillStyle = "rgba(255,255,255,0.14)"; rr(x, padX + 240, iy, 560, barH, 15); x.fill();
    x.fillStyle = b.color; rr(x, padX + 240, iy, Math.max(30, (b.n / max) * 560), barH, 15); x.fill();
    x.fillStyle = "#fff"; x.textAlign = "right"; x.font = `800 32px ${FONT}`;
    x.fillText(`${b.n}${b.unit ? ` ${b.unit}` : ""}`, W - padX, iy + 26);
    iy += gap;
  }

  if (data.taps <= 3) {
    x.textAlign = "center"; x.fillStyle = soft; x.globalAlpha = 0.9; x.font = `600 34px ${FONT}`;
    x.fillText("Quiet days count too.", W / 2, Math.min(H - 220, iy + 40)); x.globalAlpha = 1;
  }

  // Footer, above Instagram's bottom safe zone.
  x.textAlign = "center"; x.fillStyle = "#fff"; x.globalAlpha = 0.85; x.font = `600 30px ${FONT}`;
  x.fillText(`${SITE}/invite/${data.handle}`, W / 2, H - 120); x.globalAlpha = 1;
  return c;
}

/** Shares the PNG through the native share sheet when files are supported, otherwise opens it in a new tab (download if popups are blocked). */
export async function saveTapcapCard(data: TapcapCardData): Promise<"shared" | "saved" | "failed"> {
  try { await document.fonts?.ready; } catch {}
  let blob: Blob | null = null;
  try {
    blob = await new Promise<Blob | null>((r) => drawTapcapCard(data).toBlob(r, "image/png"));
  } catch { blob = null; }
  if (!blob) return "failed";
  const file = new File([blob], `tapcap-${data.handle}-${data.day}.png`, { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "My TapCap", text: `My TapCap on Tap. Join me: https://${SITE}/invite/${data.handle}` });
      return "shared";
    }
  } catch (e) {
    if ((e as Error)?.name === "AbortError") return "failed"; // cancelled on purpose; don't also download
  }
  const url = URL.createObjectURL(blob);
  // Desktop: open the PNG in a new tab so it can be viewed, then saved/copied from there.
  if (window.open(url, "_blank")) {
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
    return "saved";
  }
  // Popup blocked: fall back to a normal download.
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "saved";
}
