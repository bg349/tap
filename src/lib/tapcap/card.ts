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
  /** Short true headlines for the card title (a record day, "5 wins on the board"). The first is preferred. */
  headlines?: string[];
}

import { SITE_HOST as SITE } from "@/lib/site";
export const COLORS: Record<string, string> = {
  music: "#e8344e", chess: "#7fa650", film: "#00c46a", reddit: "#ff4500", duo: "#58cc02",
  github: "#8b7bf0", roblox: "#e2231a", steam: "#66c0f4", xbox: "#4cb64c", twitch: "#9146ff", anilist: "#02a9ff", bluesky: "#1185fe",
  mastodon: "#8c8dff", youtube: "#ff3d3d", hackernews: "#ff6600", codeforces: "#3b9ad9", hevy: "#ff8a1f", wordle: "#6aaa64",
};

export function cardDataFromStory(story: Story, me: { name: string; handle: string }, day: string): TapcapCardData {
  const intro = story.slides[0];
  const taps = Number(/^\d+/.exec(intro?.big ?? "")?.[0] ?? 0);
  const apps = Number(/\d+/.exec(intro?.sub ?? "")?.[0] ?? intro?.breakdown?.length ?? 0);
  const breakdown = (intro?.breakdown ?? []).map((b) => ({ label: b.label, n: b.n, unit: b.unit, color: COLORS[b.key] ?? "#ff6a1a" }));
  const body = story.slides.slice(1).filter((s) => s.id !== "streak");
  // One row per app first, then the week note, then the extra facts: busy days stay short, quiet days fill out.
  const highlights = [
    ...body.map((s) => ({ label: s.label, text: [s.big, s.sub].filter(Boolean).join(" · ") })),
    ...(story.note ? [{ label: "This week", text: story.note.text }] : []),
    ...body.flatMap((s) => s.extra ?? []),
  ];
  const headlines = [story.note?.headline, ...body.map((s) => s.headline)].filter((h): h is string => !!h);
  const milestone = story.milestone ? `${story.milestone.emoji} ${story.milestone.label}` : null;
  return { name: me.name, handle: me.handle, day, taps, apps, breakdown, highlights, number: story.tapcapNo ?? null, milestone, headlines };
}

import { renderCard } from "./layouts";

/** Draws the 9:16 TapCap (1080x1920). The day picks one of eight layouts and a seasonal look. Pure canvas, no external images. */
export function drawTapcapCard(data: TapcapCardData): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1080; c.height = 1920;
  renderCard(c.getContext("2d")!, data);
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
      await navigator.share({ files: [file], title: "My TapCap", text: `${data.number ? `My TapCap #${data.number}` : "My TapCap"} on Tap. Join me: https://${SITE}/invite/${data.handle}` });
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
