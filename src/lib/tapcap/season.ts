/**
 * Seasons and daily layouts for the TapCap card. Pure and deterministic: the same date always gives
 * the same season and the same layout, for everyone, so friends' cards for one day match in spirit.
 */
export type SeasonId = "newyear" | "winter" | "valentine" | "spring" | "bloom" | "summer" | "harvest" | "spooky" | "holiday";

export interface Season {
  id: SeasonId;
  name: string;
  /** Short line shown on the card. */
  greeting: string;
  /** [bg top, bg bottom, accent, soft accent, ink on paper] */
  palettes: [string, string, string, string, string][];
}

export const SEASONS: Record<SeasonId, Season> = {
  holiday: {
    id: "holiday", name: "Winter holidays", greeting: "Happy holidays",
    palettes: [
      ["#0b1d14", "#1c5a35", "#ff4d4d", "#d9f5e1", "#0b1d14"],
      ["#240b10", "#8a1c2b", "#ffd166", "#ffe0d6", "#240b10"],
      ["#0a1a33", "#1e4d8f", "#e8f4ff", "#cfe6ff", "#0a1a33"],
      ["#14202b", "#34556b", "#ffe9a8", "#dff1ff", "#14202b"],
    ],
  },
  newyear: {
    id: "newyear", name: "New year", greeting: "Fresh start",
    palettes: [["#0a0a14", "#2a1f5c", "#ffd447", "#fff1b8", "#0a0a14"], ["#10101c", "#1b3a63", "#9bf0ff", "#e0f7ff", "#10101c"]],
  },
  winter: {
    id: "winter", name: "Deep winter", greeting: "Winter days",
    palettes: [["#0c1a2e", "#2c5a82", "#bfe6ff", "#e2f2ff", "#0c1a2e"], ["#17202b", "#46607a", "#f4f9ff", "#d6e6f5", "#17202b"], ["#1a1530", "#4a3f8f", "#ffd0f0", "#e9ddff", "#1a1530"]],
  },
  valentine: {
    id: "valentine", name: "Valentine", greeting: "Spread the love",
    palettes: [["#2b0a1c", "#a8265a", "#ffc2d9", "#ffe0ec", "#2b0a1c"], ["#300c18", "#c23a4c", "#ffe9b0", "#ffd3da", "#300c18"]],
  },
  spring: {
    id: "spring", name: "Spring", greeting: "Spring is here",
    palettes: [["#0e2a1c", "#3f9a5c", "#ffe36e", "#e0f9d8", "#0e2a1c"], ["#1d1f3a", "#6a5acd", "#b8f5c4", "#e8e4ff", "#1d1f3a"], ["#2a1426", "#c0508f", "#fff3a8", "#ffe0f0", "#2a1426"]],
  },
  bloom: {
    id: "bloom", name: "Bloom", greeting: "In bloom",
    palettes: [["#142a24", "#3a8f7a", "#ffd1e8", "#dcfff2", "#142a24"], ["#2a1a05", "#d9822b", "#fff7d6", "#ffe8c2", "#2a1a05"]],
  },
  summer: {
    id: "summer", name: "Summer", greeting: "Long summer days",
    palettes: [["#06304a", "#0f8fb5", "#ffd84a", "#d4f6ff", "#06304a"], ["#40170a", "#ec6a2c", "#fff0b0", "#ffe3cc", "#40170a"], ["#08334a", "#1abc9c", "#ff9ec2", "#d9fff5", "#08334a"]],
  },
  harvest: {
    id: "harvest", name: "Autumn", greeting: "Cozy season",
    palettes: [["#2a1405", "#a8501a", "#ffd37a", "#ffe6c4", "#2a1405"], ["#2b0e0a", "#8f2a1e", "#ffc47a", "#ffdcc8", "#2b0e0a"], ["#1d1a08", "#7a7020", "#ffe9a0", "#f4efc4", "#1d1a08"]],
  },
  spooky: {
    id: "spooky", name: "Spooky season", greeting: "Spooky season",
    palettes: [["#120a1f", "#3a1a63", "#ff8a1f", "#ffd9ae", "#120a1f"], ["#0a0a0a", "#2a2a3a", "#7dff6a", "#d5ffcb", "#0a0a0a"]],
  },
};

/** Which season a calendar day (YYYY-MM-DD) falls in. Whole of December is winter holidays. */
export function seasonFor(day: string): Season {
  const m = Number(day.slice(5, 7)), d = Number(day.slice(8, 10));
  let id: SeasonId;
  if (m === 12) id = "holiday";
  else if (m === 1) id = d <= 6 ? "newyear" : "winter";
  else if (m === 2) id = d <= 14 ? "valentine" : "winter";
  else if (m === 3) id = d <= 19 ? "winter" : "spring";
  else if (m === 4) id = "spring";
  else if (m === 5) id = "bloom";
  else if (m === 6 || m === 7 || m === 8) id = "summer";
  else if (m === 9) id = "harvest";
  else if (m === 10) id = d >= 20 ? "spooky" : "harvest";
  else id = "harvest"; // November
  return SEASONS[id];
}

/** Whole days since 1970-01-01 for a YYYY-MM-DD string (timezone-free). */
export function dayNumber(day: string): number {
  return Math.floor(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) / 86_400_000);
}

export const LAYOUT_COUNT = 12;
export const LAYOUT_NAMES = ["dial", "poster", "ticket", "stack", "timeline", "bento", "sun", "paper", "scoreboard", "tiles", "rings", "chat"] as const;

/** Layout for a day: the multiplier is coprime to 8, so neighbouring days never repeat and every layout comes round. */
export function layoutFor(day: string): number {
  return (((dayNumber(day) * 5 + 3) % LAYOUT_COUNT) + LAYOUT_COUNT) % LAYOUT_COUNT;
}

/** Palette for a day within its season; rotates so back-to-back days differ in colour too. */
export function paletteFor(day: string): Season["palettes"][number] {
  const s = seasonFor(day);
  return s.palettes[((dayNumber(day) % s.palettes.length) + s.palettes.length) % s.palettes.length];
}
