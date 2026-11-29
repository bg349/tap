import { SITE_HOST } from "@/lib/site";
import type { TapcapCardData } from "./card";
import { dayNumber, layoutFor, paletteFor, seasonFor, type Season, type SeasonId } from "./season";

type Ctx = CanvasRenderingContext2D;
type Pal = Season["palettes"][number];

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";
const W = 1080, H = 1920, PAD = 80;

interface Env { x: Ctx; d: TapcapCardData; pal: Pal; season: Season; r: () => number; n: number }

// ---- helpers ------------------------------------------------------------------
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
function fit(x: Ctx, text: string, maxW: number): string {
  if (x.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && x.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
function wrap(x: Ctx, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/); const lines: string[] = []; let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = fit(x, `${lines[maxLines - 1]}…`, maxW); }
  return lines;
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
export function prettyDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const wd = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  const md = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${wd} · ${md}`.toUpperCase();
}
const rowsOf = (d: TapcapCardData) =>
  (d.highlights.length ? d.highlights : d.breakdown.map((b) => ({ label: b.label, text: `${b.n}${b.unit ? ` ${b.unit}` : ""}` }))).slice(0, 4);
const unitText = (b: { n: number; unit?: string }) => `${b.n}${b.unit ? ` ${b.unit}` : ""}`;
const tapsWord = (d: TapcapCardData) => (d.taps === 1 ? "TAP" : "TAPS");

function pill(e: Env, text: string, fill: string, color: string, px: number, py: number): number {
  const { x } = e;
  x.textAlign = "left"; x.font = `800 32px ${FONT}`;
  const w = x.measureText(text).width + 56;
  x.fillStyle = fill; rr(x, px, py - 46, w, 66, 33); x.fill();
  x.fillStyle = color; x.fillText(text, px + 28, py);
  return px + w + 16;
}
function brand(e: Env, light = true) {
  const { x, pal } = e;
  x.textAlign = "left"; x.fillStyle = light ? "#fff" : pal[4]; x.font = `800 56px ${FONT}`;
  x.fillText("tap", PAD, 190);
  x.fillStyle = pal[2]; x.beginPath(); x.arc(PAD + x.measureText("tap").width + 14, 190, 8, 0, Math.PI * 2); x.fill();
}
function dateRight(e: Env, color = e.pal[3]) {
  const { x } = e;
  x.textAlign = "right"; x.fillStyle = color; x.font = `700 34px ${FONT}`;
  x.fillText(prettyDay(e.d.day), W - PAD, 190);
  x.globalAlpha = 0.7; x.font = `700 24px ${FONT}`; x.fillText(e.season.greeting.toUpperCase(), W - PAD, 228); x.globalAlpha = 1;
}
function footer(e: Env, dark = false) {
  const { x, d } = e;
  x.textAlign = "center"; x.fillStyle = dark ? e.pal[4] : "#fff"; x.globalAlpha = 0.85; x.font = `600 30px ${FONT}`;
  x.fillText(`${SITE_HOST}/invite/${d.handle}`, W / 2, H - 120);
  x.globalAlpha = 1;
}
function stamps(e: Env, px: number, py: number) {
  let p = px;
  if (e.d.number) p = pill(e, `TapCap #${e.d.number}`, e.pal[2], e.pal[4], p, py);
  if (e.d.milestone) pill(e, e.d.milestone.slice(0, 30), "rgba(255,255,255,0.16)", "#fff", p, py);
}

// ---- season decorations --------------------------------------------------------
function flake(x: Ctx, cx: number, cy: number, r: number) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, ex = cx + Math.cos(a) * r, ey = cy + Math.sin(a) * r;
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(ex, ey);
    const bx = cx + Math.cos(a) * r * 0.62, by = cy + Math.sin(a) * r * 0.62;
    x.moveTo(bx, by); x.lineTo(bx + Math.cos(a + 0.7) * r * 0.3, by + Math.sin(a + 0.7) * r * 0.3);
    x.moveTo(bx, by); x.lineTo(bx + Math.cos(a - 0.7) * r * 0.3, by + Math.sin(a - 0.7) * r * 0.3);
    x.stroke();
  }
}
function heart(x: Ctx, cx: number, cy: number, s: number) {
  x.beginPath(); x.moveTo(cx, cy + s * 0.9);
  x.bezierCurveTo(cx - s * 1.6, cy - s * 0.2, cx - s * 0.7, cy - s * 1.2, cx, cy - s * 0.4);
  x.bezierCurveTo(cx + s * 0.7, cy - s * 1.2, cx + s * 1.6, cy - s * 0.2, cx, cy + s * 0.9);
  x.fill();
}
function sparkle(x: Ctx, cx: number, cy: number, s: number) {
  x.beginPath(); x.moveTo(cx, cy - s);
  x.quadraticCurveTo(cx, cy, cx + s, cy); x.quadraticCurveTo(cx, cy, cx, cy + s);
  x.quadraticCurveTo(cx, cy, cx - s, cy); x.quadraticCurveTo(cx, cy, cx, cy - s); x.fill();
}
function flower(x: Ctx, cx: number, cy: number, s: number) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    x.beginPath(); x.ellipse(cx + Math.cos(a) * s * 0.55, cy + Math.sin(a) * s * 0.55, s * 0.5, s * 0.3, a, 0, Math.PI * 2); x.fill();
  }
}
function leaf(x: Ctx, cx: number, cy: number, s: number, a: number) {
  x.save(); x.translate(cx, cy); x.rotate(a);
  x.beginPath(); x.moveTo(0, -s); x.quadraticCurveTo(s * 0.9, -s * 0.2, 0, s); x.quadraticCurveTo(-s * 0.9, -s * 0.2, 0, -s); x.fill();
  x.restore();
}
function bat(x: Ctx, cx: number, cy: number, s: number) {
  x.beginPath(); x.moveTo(cx, cy);
  x.quadraticCurveTo(cx - s * 0.6, cy - s * 0.9, cx - s * 1.5, cy - s * 0.3);
  x.quadraticCurveTo(cx - s, cy, cx - s * 0.8, cy + s * 0.5);
  x.quadraticCurveTo(cx - s * 0.4, cy + s * 0.1, cx, cy + s * 0.5);
  x.quadraticCurveTo(cx + s * 0.4, cy + s * 0.1, cx + s * 0.8, cy + s * 0.5);
  x.quadraticCurveTo(cx + s, cy, cx + s * 1.5, cy - s * 0.3);
  x.quadraticCurveTo(cx + s * 0.6, cy - s * 0.9, cx, cy); x.fill();
}
const ORN: Record<SeasonId, string> = {
  holiday: "flake", winter: "flake", newyear: "sparkle", valentine: "heart", spring: "flower", bloom: "flower", summer: "sparkle", harvest: "leaf", spooky: "bat",
};

/** Scattered seasonal shapes behind the content, plus a decorative top band (lights, sun, hearts…). */
function decorate(e: Env) {
  const { x, season, pal, r } = e;
  const kind = ORN[season.id];
  x.save();
  x.fillStyle = pal[3]; x.strokeStyle = pal[3]; x.lineCap = "round"; x.lineWidth = 3;
  for (let i = 0; i < 30; i++) {
    const px = r() * W, py = r() * H, s = 12 + r() * 30;
    x.globalAlpha = 0.1 + r() * 0.3;
    if (kind === "flake") flake(x, px, py, s);
    else if (kind === "heart") heart(x, px, py, s * 0.8);
    else if (kind === "flower") { x.fillStyle = i % 2 ? pal[3] : pal[2]; flower(x, px, py, s); }
    else if (kind === "leaf") { x.fillStyle = i % 3 ? pal[2] : pal[3]; leaf(x, px, py, s, r() * 6); }
    else if (kind === "bat") { if (i % 3) { x.fillStyle = pal[2]; bat(x, px, py, s * 0.7); } else sparkle(x, px, py, s * 0.6); }
    else sparkle(x, px, py, s * 0.7);
  }
  x.globalAlpha = 1;
  // top band
  if (season.id === "holiday") {
    const cols = ["#ff5252", "#ffd166", "#5ee08a", "#6ec1ff"];
    x.strokeStyle = "rgba(255,255,255,0.35)"; x.lineWidth = 4;
    x.beginPath();
    for (let px = -10; px <= W + 10; px += 10) { const py = 62 + 34 * Math.sin((px / W) * Math.PI * 3.2); if (px === -10) x.moveTo(px, py); else x.lineTo(px, py); }
    x.stroke();
    for (let i = 0; i < 12; i++) {
      const px = 40 + i * 92, py = 62 + 34 * Math.sin((px / W) * Math.PI * 3.2);
      const g = x.createRadialGradient(px, py + 30, 2, px, py + 30, 46);
      g.addColorStop(0, `${cols[i % 4]}aa`); g.addColorStop(1, `${cols[i % 4]}00`);
      x.fillStyle = g; x.fillRect(px - 50, py - 20, 100, 110);
      x.fillStyle = cols[i % 4]; x.beginPath(); x.ellipse(px, py + 24, 11, 18, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#555"; x.fillRect(px - 5, py + 2, 10, 8);
    }
  } else if (season.id === "summer") {
    x.fillStyle = pal[2]; x.globalAlpha = 0.9; x.beginPath(); x.arc(W - 120, 90, 50, 0, Math.PI * 2); x.fill();
    x.strokeStyle = pal[2]; x.lineWidth = 8;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; x.beginPath(); x.moveTo(W - 120 + Math.cos(a) * 68, 90 + Math.sin(a) * 68); x.lineTo(W - 120 + Math.cos(a) * 92, 90 + Math.sin(a) * 92); x.stroke(); }
    x.globalAlpha = 1;
  } else if (season.id === "valentine") {
    x.fillStyle = pal[2]; x.globalAlpha = 0.9;
    for (let i = 0; i < 7; i++) heart(x, 130 + i * 140, 70 + (i % 2) * 22, 26 + (i % 3) * 5);
    x.globalAlpha = 1;
  } else if (season.id === "newyear") {
    const cols = [pal[2], "#fff", "#ff6aa8", "#6ec1ff"];
    for (let i = 0; i < 40; i++) { x.fillStyle = cols[i % 4]; x.save(); x.translate(r() * W, r() * 140); x.rotate(r() * 6); x.fillRect(-8, -4, 16, 8); x.restore(); }
  } else if (season.id === "spooky") {
    x.fillStyle = "#fff"; x.globalAlpha = 0.85; x.beginPath(); x.arc(W - 140, 100, 44, 0, Math.PI * 2); x.fill();
    x.fillStyle = pal[1]; x.beginPath(); x.arc(W - 118, 90, 40, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1;
  }
  x.restore();
}

// ---- layouts -------------------------------------------------------------------
function dial(e: Env) {
  const { x, d, pal } = e; const [, c2, acc, soft, ink] = pal;
  const ticks = [48, 60, 72, 90][e.n % 4], style = e.n % 3, tilt = ((e.n % 7) - 3) * 0.008, flip = e.n % 2 === 0;
  brand(e); dateRight(e);
  x.textAlign = "left"; x.fillStyle = "#fff"; x.font = `800 64px ${FONT}`; x.fillText(fit(x, d.name, W - PAD * 2), PAD, 280);
  x.fillStyle = soft; x.font = `500 34px ${FONT}`; x.fillText(`@${d.handle}`, PAD, 330);
  const dcx = W / 2 + (flip ? -50 : 50), dcy = 640, R = 250;
  const frac = Math.min(1, 0.2 + 0.8 * Math.sqrt(Math.min(1, d.taps / 30))), start = -Math.PI / 2;
  x.save();
  x.fillStyle = "rgba(255,255,255,0.07)"; x.beginPath(); x.arc(dcx, dcy, R + 70, 0, Math.PI * 2); x.fill();
  for (let i = 0; i < ticks; i++) {
    const a = start + (i / ticks) * Math.PI * 2, on = i / ticks <= frac, long = i % 5 === 0;
    x.strokeStyle = on ? acc : "rgba(255,255,255,0.28)"; x.lineWidth = long ? 6 : 3; x.lineCap = "round";
    const r1 = R + (long ? 58 : 48), r0 = R + 30;
    x.beginPath(); x.moveTo(dcx + Math.cos(a) * r0, dcy + Math.sin(a) * r0); x.lineTo(dcx + Math.cos(a) * r1, dcy + Math.sin(a) * r1); x.stroke();
  }
  x.lineWidth = 36; x.strokeStyle = "rgba(255,255,255,0.14)"; x.beginPath(); x.arc(dcx, dcy, R - 10, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = acc; x.lineCap = style === 1 ? "butt" : "round";
  if (style === 1) x.setLineDash([22, 10]); else if (style === 2) x.setLineDash([1, 30]);
  x.beginPath(); x.arc(dcx, dcy, R - 10, start, start + Math.PI * 2 * frac); x.stroke();
  x.restore();
  x.textAlign = "center"; x.fillStyle = "#fff";
  const big = String(d.taps); x.font = `900 ${big.length > 2 ? 190 : 250}px ${FONT}`; x.fillText(big, dcx, dcy + 70);
  x.font = `700 40px ${FONT}`; x.fillStyle = soft; x.fillText(`${tapsWord(d)} TODAY`, dcx, dcy + 135);
  x.font = `500 30px ${FONT}`; x.globalAlpha = 0.8; x.fillText(`across ${d.apps} app${d.apps === 1 ? "" : "s"}`, dcx, dcy + 180); x.globalAlpha = 1;
  stamps(e, PAD, 1000);
  const rx = PAD, ry = 1040, rw = W - PAD * 2, rows = rowsOf(d), rh = 120 + Math.max(1, rows.length) * 62 + 40;
  x.save();
  x.translate(rx + rw / 2, ry + rh / 2); x.rotate(tilt); x.translate(-(rx + rw / 2), -(ry + rh / 2));
  x.shadowColor = "rgba(0,0,0,0.35)"; x.shadowBlur = 40; x.shadowOffsetY = 18;
  x.fillStyle = "#fbf7ef"; rr(x, rx, ry, rw, rh, 28); x.fill(); x.shadowColor = "transparent";
  x.fillStyle = c2;
  for (let i = 0; i < rw; i += 28) { x.beginPath(); x.moveTo(rx + i, ry + rh + 1); x.lineTo(rx + i + 14, ry + rh - 14); x.lineTo(rx + i + 28, ry + rh + 1); x.closePath(); x.fill(); }
  x.fillStyle = ink; x.textAlign = "left"; x.font = `800 30px ${FONT}`; x.fillText("TODAY'S RECEIPT", rx + 44, ry + 70);
  x.textAlign = "right"; x.font = `600 26px ${FONT}`; x.globalAlpha = 0.6; x.fillText(`${d.taps} ${tapsWord(d)}`, rx + rw - 44, ry + 70); x.globalAlpha = 1;
  x.strokeStyle = ink; x.globalAlpha = 0.25; x.lineWidth = 3; x.setLineDash([10, 8]);
  x.beginPath(); x.moveTo(rx + 44, ry + 100); x.lineTo(rx + rw - 44, ry + 100); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
  let ly = ry + 160;
  if (!rows.length) { x.textAlign = "left"; x.font = `600 32px ${FONT}`; x.fillStyle = ink; x.fillText("A quiet, simple day.", rx + 44, ly); }
  for (const h of rows) {
    x.textAlign = "left"; x.fillStyle = ink; x.font = `800 32px ${FONT}`;
    const lw = x.measureText(h.label).width; x.fillText(h.label, rx + 44, ly);
    x.font = `600 30px ${FONT}`; const text = fit(x, h.text, rw - 88 - lw - 24);
    x.textAlign = "right"; x.fillText(text, rx + rw - 44, ly);
    x.globalAlpha = 0.3; x.setLineDash([2, 10]); x.lineWidth = 3; x.strokeStyle = ink; x.lineCap = "round";
    x.beginPath(); x.moveTo(rx + 44 + lw + 14, ly - 8); x.lineTo(rx + rw - 44 - x.measureText(text).width - 14, ly - 8); x.stroke();
    x.setLineDash([]); x.globalAlpha = 1; ly += 62;
  }
  x.restore();
  const items = d.breakdown.slice(0, 4); let iy = ry + rh + 110;
  x.textAlign = "left"; x.fillStyle = soft; x.font = `800 28px ${FONT}`; x.fillText("INDEX", PAD, iy - 28);
  const max = Math.max(1, ...items.map((b) => b.n));
  for (const b of items) {
    x.fillStyle = "#fff"; x.font = `700 30px ${FONT}`; x.textAlign = "left"; x.fillText(fit(x, b.label, 210), PAD, iy + 24);
    x.fillStyle = "rgba(255,255,255,0.14)"; rr(x, PAD + 240, iy, 560, 30, 15); x.fill();
    x.fillStyle = b.color; rr(x, PAD + 240, iy, Math.max(30, (b.n / max) * 560), 30, 15); x.fill();
    x.fillStyle = "#fff"; x.textAlign = "right"; x.font = `800 32px ${FONT}`; x.fillText(unitText(b), W - PAD, iy + 26); iy += 62;
  }
  if (d.taps <= 3) { x.textAlign = "center"; x.fillStyle = soft; x.font = `600 34px ${FONT}`; x.fillText("Quiet days count too.", W / 2, Math.min(H - 260, iy + 40)); }
  footer(e);
}

function poster(e: Env) {
  const { x, d, pal } = e; const [, , acc, soft] = pal;
  brand(e); dateRight(e);
  x.save(); x.translate(PAD - 10, 1500); x.rotate(-Math.PI / 2);
  x.textAlign = "left"; x.fillStyle = soft; x.globalAlpha = 0.75; x.font = `800 40px ${FONT}`;
  x.fillText(fit(x, `${d.name.toUpperCase()}  ·  @${d.handle}`, 1100), 0, 0); x.restore();
  const big = String(d.taps), size = big.length > 2 ? 560 : big.length === 2 ? 760 : 960;
  x.textAlign = "center"; x.font = `900 ${size}px ${FONT}`;
  x.fillStyle = "rgba(255,255,255,0.08)"; x.fillText(big, W / 2 + 40, 820);
  x.lineWidth = 6; x.strokeStyle = acc; x.strokeText(big, W / 2 + 28, 808);
  x.fillStyle = "#fff"; x.fillText(big, W / 2 + 20, 800);
  x.fillStyle = acc; x.font = `900 84px ${FONT}`; x.fillText(`${tapsWord(d)} TODAY`, W / 2 + 20, 930);
  x.font = `600 36px ${FONT}`; x.fillStyle = soft; x.fillText(`across ${d.apps} app${d.apps === 1 ? "" : "s"}`, W / 2 + 20, 990);
  stamps(e, 170, 1090);
  let y = 1190; const rows = rowsOf(d);
  for (const h of rows) {
    x.textAlign = "left"; x.fillStyle = acc; x.font = `800 26px ${FONT}`; x.fillText(h.label.toUpperCase(), 170, y);
    x.fillStyle = "#fff"; x.font = `700 40px ${FONT}`; x.fillText(fit(x, h.text, W - 170 - PAD), 170, y + 46); y += 108;
  }
  // one stacked bar for the whole day
  const items = d.breakdown.slice(0, 5), tot = Math.max(1, items.reduce((s, b) => s + b.n, 0));
  const by = Math.max(y + 10, 1650), bw = W - 170 - PAD; let bx = 170;
  items.forEach((b, i) => { const w = Math.max(14, (b.n / tot) * bw); x.fillStyle = b.color; rr(x, bx, by, w - 6, 26, 13); x.fill(); bx += w; void i; });
  x.textAlign = "left"; x.font = `600 24px ${FONT}`; x.fillStyle = soft;
  x.fillText(fit(x, items.map((b) => b.label).join("  ·  "), bw), 170, by + 62);
  footer(e);
}

function ticket(e: Env) {
  const { x, d, pal } = e; const [c1, , acc, soft, ink] = pal;
  brand(e); dateRight(e);
  const tx = PAD, ty = 270, tw = W - PAD * 2, th = 1260, cut = 760;
  x.save();
  x.translate(W / 2, ty + th / 2); x.rotate(-0.025); x.translate(-W / 2, -(ty + th / 2));
  x.shadowColor = "rgba(0,0,0,0.4)"; x.shadowBlur = 50; x.shadowOffsetY = 22;
  x.fillStyle = "#fbf7ef"; rr(x, tx, ty, tw, th, 36); x.fill(); x.shadowColor = "transparent";
  x.fillStyle = c1; // notches
  for (const sx of [tx, tx + tw]) { x.beginPath(); x.arc(sx, ty + cut, 34, 0, Math.PI * 2); x.fill(); }
  x.strokeStyle = ink; x.globalAlpha = 0.3; x.lineWidth = 4; x.setLineDash([14, 12]);
  x.beginPath(); x.moveTo(tx + 50, ty + cut); x.lineTo(tx + tw - 50, ty + cut); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
  x.fillStyle = acc; rr(x, tx, ty, tw, 110, 36); x.fill(); x.fillRect(tx, ty + 60, tw, 50);
  x.fillStyle = ink; x.textAlign = "left"; x.font = `900 40px ${FONT}`; x.fillText("ADMIT ONE · TAPCAP", tx + 50, ty + 70);
  x.textAlign = "right"; x.font = `800 40px ${FONT}`; x.fillText(d.number ? `No. ${d.number}` : "★", tx + tw - 50, ty + 70);
  x.textAlign = "left"; x.fillStyle = ink; x.globalAlpha = 0.6; x.font = `700 28px ${FONT}`; x.fillText("HOLDER", tx + 50, ty + 190);
  x.globalAlpha = 1; x.font = `800 60px ${FONT}`; x.fillText(fit(x, d.name, tw - 100), tx + 50, ty + 255);
  x.globalAlpha = 0.6; x.font = `500 32px ${FONT}`; x.fillText(`@${d.handle}`, tx + 50, ty + 302); x.globalAlpha = 1;
  const big = String(d.taps); x.font = `900 ${big.length > 2 ? 230 : 330}px ${FONT}`; x.fillStyle = ink; x.fillText(big, tx + 50, ty + 600);
  x.font = `800 44px ${FONT}`; x.fillStyle = ink; x.globalAlpha = 0.75; x.fillText(`${tapsWord(d)} · ${d.apps} APP${d.apps === 1 ? "" : "S"}`, tx + 50, ty + 680); x.globalAlpha = 1;
  if (d.milestone) { x.fillStyle = ink; x.globalAlpha = 0.7; x.font = `700 30px ${FONT}`; x.textAlign = "right"; x.fillText(fit(x, d.milestone, 420), tx + tw - 50, ty + 680); x.globalAlpha = 1; }
  // stub
  x.textAlign = "left"; let y = ty + cut + 90;
  for (const h of rowsOf(d)) {
    x.fillStyle = ink; x.font = `800 30px ${FONT}`; x.fillText(h.label, tx + 50, y);
    x.font = `600 30px ${FONT}`; x.textAlign = "right"; x.fillText(fit(x, h.text, tw - 100 - 200), tx + tw - 50, y); x.textAlign = "left"; y += 66;
  }
  // barcode from the day's apps
  const by = ty + th - 150, r = e.r; let bx = tx + 50;
  const ink2 = ink; x.fillStyle = ink2;
  while (bx < tx + tw - 50) { const w = 3 + Math.floor(r() * 9); x.fillRect(bx, by, w, 90); bx += w + 3 + Math.floor(r() * 7); }
  x.restore();
  void soft; footer(e);
}

function stack(e: Env) {
  const { x, d, pal, r } = e; const [, , acc, soft, ink] = pal;
  brand(e); dateRight(e);
  x.textAlign = "left"; x.fillStyle = "#fff"; x.font = `900 92px ${FONT}`; x.fillText(fit(x, d.name, 640), PAD, 330);
  x.fillStyle = soft; x.font = `500 36px ${FONT}`; x.fillText(`@${d.handle}`, PAD, 385);
  // sticker
  x.save(); x.translate(W - 230, 430); x.rotate(0.14);
  x.shadowColor = "rgba(0,0,0,0.35)"; x.shadowBlur = 30; x.shadowOffsetY = 12;
  x.fillStyle = acc; x.beginPath(); x.arc(0, 0, 170, 0, Math.PI * 2); x.fill(); x.shadowColor = "transparent";
  x.strokeStyle = ink; x.globalAlpha = 0.35; x.lineWidth = 4; x.setLineDash([8, 10]); x.beginPath(); x.arc(0, 0, 150, 0, Math.PI * 2); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
  x.fillStyle = ink; x.textAlign = "center"; const big = String(d.taps); x.font = `900 ${big.length > 2 ? 110 : 150}px ${FONT}`; x.fillText(big, 0, 30);
  x.font = `800 34px ${FONT}`; x.fillText(`${tapsWord(d)} TODAY`, 0, 80); x.restore();
  stamps(e, PAD, 520);
  // polaroid-ish cards
  const rows = rowsOf(d); let y = 620;
  rows.forEach((h, i) => {
    const cw = 760, ch = 190, cx0 = i % 2 ? W - PAD - cw : PAD + 20;
    x.save(); x.translate(cx0 + cw / 2, y + ch / 2); x.rotate((i % 2 ? 1 : -1) * (0.025 + r() * 0.03)); x.translate(-cw / 2, -ch / 2);
    x.shadowColor = "rgba(0,0,0,0.38)"; x.shadowBlur = 30; x.shadowOffsetY = 14;
    x.fillStyle = "#fbf7ef"; rr(x, 0, 0, cw, ch, 20); x.fill(); x.shadowColor = "transparent";
    x.fillStyle = acc; rr(x, 24, 28, 14, ch - 56, 7); x.fill();
    x.textAlign = "left"; x.fillStyle = ink; x.globalAlpha = 0.6; x.font = `800 26px ${FONT}`; x.fillText(h.label.toUpperCase(), 62, 66); x.globalAlpha = 1;
    x.font = `800 40px ${FONT}`; const ls = wrap(x, h.text, cw - 110, 2); ls.forEach((l, k) => x.fillText(l, 62, 120 + k * 50));
    x.restore(); y += 230;
  });
  // app chips
  let cx = PAD, cy = Math.max(y + 40, 1480);
  x.font = `700 30px ${FONT}`;
  for (const b of d.breakdown.slice(0, 5)) {
    const t = `${b.label} ${unitText(b)}`, w = x.measureText(t).width + 80;
    if (cx + w > W - PAD) { cx = PAD; cy += 84; }
    x.fillStyle = "rgba(255,255,255,0.14)"; rr(x, cx, cy, w, 64, 32); x.fill();
    x.fillStyle = b.color; x.beginPath(); x.arc(cx + 32, cy + 32, 12, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#fff"; x.textAlign = "left"; x.fillText(t, cx + 56, cy + 42); cx += w + 14;
  }
  footer(e);
}

function timeline(e: Env) {
  const { x, d, pal } = e; const [, , acc, soft] = pal;
  brand(e); dateRight(e);
  x.textAlign = "left"; x.fillStyle = "#fff"; x.font = `800 60px ${FONT}`; x.fillText(fit(x, d.name, W - PAD * 2), PAD, 290);
  x.fillStyle = soft; x.font = `500 32px ${FONT}`; x.fillText(`@${d.handle}`, PAD, 336);
  const lx = 170, top = 430;
  x.strokeStyle = "rgba(255,255,255,0.3)"; x.lineWidth = 6; x.lineCap = "round"; x.setLineDash([2, 18]);
  x.beginPath(); x.moveTo(lx, top); x.lineTo(lx, 1700); x.stroke(); x.setLineDash([]);
  x.fillStyle = acc; x.beginPath(); x.arc(lx, top + 60, 34, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#fff"; x.font = `900 ${String(d.taps).length > 2 ? 120 : 160}px ${FONT}`; x.fillText(String(d.taps), lx + 80, top + 110);
  x.font = `800 40px ${FONT}`; x.fillStyle = soft; x.fillText(`${tapsWord(d)} · ${d.apps} APP${d.apps === 1 ? "" : "S"}`, lx + 90, top + 170);
  stamps(e, lx + 80, top + 260);
  let y = top + 380;
  const max = Math.max(1, ...d.breakdown.map((b) => b.n));
  for (const b of d.breakdown.slice(0, 4)) {
    x.fillStyle = b.color; x.beginPath(); x.arc(lx, y, 22, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#fff"; x.textAlign = "left"; x.font = `800 38px ${FONT}`; x.fillText(fit(x, b.label, 380), lx + 70, y + 12);
    x.fillStyle = "rgba(255,255,255,0.14)"; rr(x, lx + 470, y - 12, 260, 24, 12); x.fill();
    x.fillStyle = b.color; rr(x, lx + 470, y - 12, Math.max(24, (b.n / max) * 260), 24, 12); x.fill();
    x.fillStyle = "#fff"; x.textAlign = "right"; x.font = `700 32px ${FONT}`; x.fillText(unitText(b), W - PAD, y + 12); y += 100;
  }
  y += 10;
  for (const h of d.highlights.slice(0, 3)) {
    x.fillStyle = "rgba(255,255,255,0.5)"; x.beginPath(); x.arc(lx, y, 10, 0, Math.PI * 2); x.fill();
    x.textAlign = "left"; x.fillStyle = soft; x.font = `800 24px ${FONT}`; x.fillText(h.label.toUpperCase(), lx + 70, y - 6);
    x.fillStyle = "#fff"; x.font = `600 34px ${FONT}`; x.fillText(fit(x, h.text, W - lx - 70 - PAD), lx + 70, y + 36); y += 104;
  }
  footer(e);
}

function bento(e: Env) {
  const { x, d, pal } = e; const [, , acc, soft, ink] = pal;
  brand(e); dateRight(e);
  const tile = (px: number, py: number, w: number, h: number, fill = "rgba(255,255,255,0.12)") => { x.fillStyle = fill; rr(x, px, py, w, h, 44); x.fill(); };
  x.textAlign = "left"; x.fillStyle = "#fff"; x.font = `800 56px ${FONT}`; x.fillText(fit(x, d.name, W - PAD * 2), PAD, 290);
  const gx = 20, cw = (W - PAD * 2 - gx) / 2;
  tile(PAD, 350, cw * 2 + gx, 400, acc);
  x.fillStyle = ink; const big = String(d.taps); x.font = `900 ${big.length > 2 ? 250 : 330}px ${FONT}`; x.fillText(big, PAD + 50, 640);
  x.font = `800 48px ${FONT}`; x.fillText(`${tapsWord(d)} TODAY`, PAD + 50, 710);
  tile(PAD, 770, cw, 220);
  x.fillStyle = "#fff"; x.font = `900 120px ${FONT}`; x.fillText(String(d.apps), PAD + 40, 910);
  x.fillStyle = soft; x.font = `700 32px ${FONT}`; x.fillText(d.apps === 1 ? "APP" : "APPS", PAD + 40, 962);
  tile(PAD + cw + gx, 770, cw, 220, "rgba(255,255,255,0.2)");
  x.fillStyle = "#fff"; x.font = `900 ${d.number && d.number > 99 ? 90 : 120}px ${FONT}`; x.fillText(d.number ? `#${d.number}` : "★", PAD + cw + gx + 40, 910);
  x.fillStyle = soft; x.font = `700 32px ${FONT}`; x.fillText(d.milestone ? fit(x, d.milestone, cw - 60) : "TAPCAP", PAD + cw + gx + 40, 962);
  let y = 1010;
  for (const h of rowsOf(d).slice(0, 3)) {
    tile(PAD, y, cw * 2 + gx, 150);
    x.fillStyle = soft; x.font = `800 26px ${FONT}`; x.fillText(h.label.toUpperCase(), PAD + 44, y + 55);
    x.fillStyle = "#fff"; x.font = `700 40px ${FONT}`; x.fillText(fit(x, h.text, cw * 2 + gx - 88), PAD + 44, y + 112); y += 170;
  }
  // vertical bars tile
  const items = d.breakdown.slice(0, 5), max = Math.max(1, ...items.map((b) => b.n)), bh = Math.min(260, 1730 - y - 200);
  if (bh > 120) {
    tile(PAD, y, cw * 2 + gx, bh + 130);
    const bw = 90, slot = (cw * 2 + gx - 80) / Math.max(1, items.length);
    items.forEach((b, i) => {
      const h = Math.max(20, (b.n / max) * bh), bx = PAD + 60 + i * slot;
      x.fillStyle = b.color; rr(x, bx, y + 40 + bh - h, bw, h, 20); x.fill();
      x.fillStyle = "#fff"; x.textAlign = "left"; x.font = `700 24px ${FONT}`; x.fillText(fit(x, b.label, slot - 6), bx, y + bh + 90);
    });
  }
  footer(e);
}

function sun(e: Env) {
  const { x, d, pal } = e; const [, , acc, soft, ink] = pal;
  brand(e); dateRight(e);
  x.textAlign = "center"; x.fillStyle = "#fff"; x.font = `800 60px ${FONT}`; x.fillText(fit(x, d.name, W - PAD * 2), W / 2, 290);
  x.fillStyle = soft; x.font = `500 32px ${FONT}`; x.fillText(`@${d.handle}`, W / 2, 336);
  const cx = W / 2, cy = 840, items = d.breakdown.slice(0, 6), max = Math.max(1, ...items.map((b) => b.n));
  for (let i = 1; i <= 3; i++) { x.strokeStyle = `rgba(255,255,255,${0.12 / i})`; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, 200 + i * 90, 0, Math.PI * 2); x.stroke(); }
  items.forEach((b, i) => {
    const a = -Math.PI / 2 + (i / Math.max(items.length, 1)) * Math.PI * 2, len = 60 + (b.n / max) * 160;
    x.strokeStyle = b.color; x.lineWidth = 34; x.lineCap = "round";
    x.beginPath(); x.moveTo(cx + Math.cos(a) * 230, cy + Math.sin(a) * 230); x.lineTo(cx + Math.cos(a) * (230 + len), cy + Math.sin(a) * (230 + len)); x.stroke();
  });
  x.fillStyle = acc; x.beginPath(); x.arc(cx, cy, 215, 0, Math.PI * 2); x.fill();
  x.fillStyle = ink; x.textAlign = "center"; const big = String(d.taps); x.font = `900 ${big.length > 2 ? 150 : 210}px ${FONT}`; x.fillText(big, cx, cy + 50);
  x.font = `800 38px ${FONT}`; x.fillText(`${tapsWord(d)} TODAY`, cx, cy + 110);
  // legend
  x.font = `700 30px ${FONT}`; x.textAlign = "left";
  items.forEach((b, i) => {
    const col = i % 2, row = Math.floor(i / 2), lx = PAD + 20 + col * 480, ly = 1310 + row * 58;
    x.fillStyle = b.color; x.beginPath(); x.arc(lx, ly - 10, 12, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#fff"; x.fillText(fit(x, `${b.label}  ${unitText(b)}`, 400), lx + 28, ly);
  });
  stamps(e, PAD, 1520);
  let y = 1595; x.textAlign = "left";
  for (const h of rowsOf(d).slice(0, 2)) {
    x.fillStyle = soft; x.font = `800 24px ${FONT}`; x.fillText(h.label.toUpperCase(), PAD, y);
    x.fillStyle = "#fff"; x.font = `600 34px ${FONT}`; x.fillText(fit(x, h.text, W - PAD * 2), PAD, y + 42); y += 96;
  }
  footer(e);
}

function paper(e: Env) {
  const { x, d, pal } = e; const ink = pal[4];
  const px = 50, py = 130, pw = W - 100, ph = H - 300;
  x.save(); x.shadowColor = "rgba(0,0,0,0.45)"; x.shadowBlur = 50; x.shadowOffsetY = 20;
  x.fillStyle = "#f6efe0"; rr(x, px, py, pw, ph, 18); x.fill(); x.restore();
  x.strokeStyle = ink; x.lineWidth = 3; x.globalAlpha = 0.55; x.strokeRect(px + 26, py + 26, pw - 52, ph - 52); x.globalAlpha = 1;
  x.textAlign = "center"; x.fillStyle = ink; x.font = `900 92px ${SERIF}`; x.fillText("The Daily Tap", W / 2, py + 150);
  x.fillRect(px + 60, py + 180, pw - 120, 4); x.fillRect(px + 60, py + 192, pw - 120, 1.5);
  x.font = `700 26px ${SERIF}`; x.textAlign = "left"; x.fillText(prettyDay(d.day), px + 60, py + 235);
  x.textAlign = "center"; x.fillText(d.number ? `EDITION No. ${d.number}` : "SPECIAL EDITION", W / 2, py + 235);
  x.textAlign = "right"; x.fillText(`@${d.handle}`, px + pw - 60, py + 235);
  x.fillRect(px + 60, py + 255, pw - 120, 1.5);
  x.textAlign = "left"; x.font = `900 84px ${SERIF}`;
  const head = wrap(x, `${d.name} logs ${d.taps} ${d.taps === 1 ? "tap" : "taps"} across ${d.apps} app${d.apps === 1 ? "" : "s"}`, pw - 120, 3);
  head.forEach((l, i) => x.fillText(l, px + 60, py + 360 + i * 96));
  let y = py + 360 + head.length * 96 + 20;
  if (d.milestone) { x.font = `italic 700 34px ${SERIF}`; x.fillText(`— ${d.milestone.replace(/^\S+\s/, "")}`, px + 60, y); y += 50; }
  x.fillRect(px + 60, y, pw - 120, 1.5); y += 56;
  const colW = (pw - 120 - 50) / 2; const rows = d.highlights.length ? d.highlights.slice(0, 4) : [];
  rows.forEach((h, i) => {
    const cx0 = px + 60 + (i % 2) * (colW + 50), cy0 = y + Math.floor(i / 2) * 200;
    x.font = `800 24px ${FONT}`; x.fillStyle = ink; x.globalAlpha = 0.6; x.fillText(h.label.toUpperCase(), cx0, cy0); x.globalAlpha = 1;
    x.fillStyle = ink; x.font = `600 36px ${SERIF}`; wrap(x, h.text, colW, 4).forEach((l, k) => x.fillText(l, cx0, cy0 + 48 + k * 44));
  });
  if (rows.length) y += Math.ceil(rows.length / 2) * 200;
  x.fillStyle = ink; x.fillRect(px + 60, y - 10, pw - 120, 1.5); y += 50;
  x.font = `800 26px ${FONT}`; x.fillText("MARKETS", px + 60, y); y += 30;
  const max = Math.max(1, ...d.breakdown.map((b) => b.n));
  for (const b of d.breakdown.slice(0, 5)) {
    y += 56; x.fillStyle = ink; x.font = `700 32px ${SERIF}`; x.textAlign = "left"; x.fillText(fit(x, b.label, 300), px + 60, y);
    x.fillStyle = "rgba(0,0,0,0.1)"; x.fillRect(px + 400, y - 22, 360, 16); x.fillStyle = b.color; x.fillRect(px + 400, y - 22, Math.max(16, (b.n / max) * 360), 16);
    x.fillStyle = ink; x.textAlign = "right"; x.font = `800 32px ${SERIF}`; x.fillText(`▲ ${unitText(b)}`, px + pw - 60, y);
  }
  footer(e);
}

const LAYOUTS: ((e: Env) => void)[] = [dial, poster, ticket, stack, timeline, bento, sun, paper];

/** Draws the 9:16 TapCap (1080x1920) for `d`. The day picks the layout and season; nothing else changes the structure. */
export function renderCard(x: Ctx, d: TapcapCardData) {
  const pal = paletteFor(d.day), season = seasonFor(d.day);
  const idx = layoutFor(d.day);
  const e: Env = { x, d, pal, season, r: rng(hash(`${d.day}|${season.id}`)), n: dayNumber(d.day) };
  x.textBaseline = "alphabetic";
  const bg = x.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, pal[0]); bg.addColorStop(1, pal[1]);
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W * 0.7, 320, 0, W * 0.7, 320, 760);
  glow.addColorStop(0, `${pal[2]}33`); glow.addColorStop(1, `${pal[2]}00`);
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  decorate(e);
  LAYOUTS[idx](e);
}
