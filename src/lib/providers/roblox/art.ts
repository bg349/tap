/** A Roblox item's game icon: the stored one, or (for older sessions saved without it) one resolved from the game's place id in its link. */
export function robloxArt(payload: Record<string, unknown> | null | undefined): string | null {
  const img = payload?.image;
  if (typeof img === "string" && img.startsWith("https://")) return img;
  const m = typeof payload?.url === "string" ? /\/games\/(\d+)/.exec(payload.url) : null;
  return m ? `/api/roblox-icon?place=${m[1]}` : null;
}
