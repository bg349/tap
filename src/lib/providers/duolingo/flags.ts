// Flag emoji for a Duolingo course name, so a "Practiced Spanish" tile shows 🇪🇸 instead of a generic icon.
const FLAGS: Record<string, string> = {
  spanish: "🇪🇸", french: "🇫🇷", german: "🇩🇪", italian: "🇮🇹", portuguese: "🇧🇷", english: "🇬🇧",
  japanese: "🇯🇵", korean: "🇰🇷", chinese: "🇨🇳", mandarin: "🇨🇳", russian: "🇷🇺", arabic: "🇸🇦",
  hindi: "🇮🇳", turkish: "🇹🇷", dutch: "🇳🇱", swedish: "🇸🇪", norwegian: "🇳🇴", danish: "🇩🇰",
  polish: "🇵🇱", greek: "🇬🇷", hebrew: "🇮🇱", vietnamese: "🇻🇳", ukrainian: "🇺🇦", czech: "🇨🇿",
  romanian: "🇷🇴", hungarian: "🇭🇺", indonesian: "🇮🇩", finnish: "🇫🇮", irish: "🇮🇪", scottish: "🏴󠁧󠁢󠁳󠁣󠁴󠁿",
  welsh: "🏴󠁧󠁢󠁷󠁬󠁳󠁿", swahili: "🇰🇪", haitian: "🇭🇹", navajo: "🪶", esperanto: "🟩", latin: "🏛️",
  "high valyrian": "🐉", klingon: "🖖",
};

/** 🇪🇸 for "Spanish", "Spanish for English speakers", etc.; 🗣️ when the language is unknown. */
export function duolingoIcon(language?: string | null): string {
  const key = (language ?? "").toLowerCase();
  if (!key) return "🗣️";
  if (key.includes("chess")) return "♟️";
  if (key.includes("math")) return "➗";
  if (key.includes("music")) return "🎹";
  if (FLAGS[key]) return FLAGS[key];
  const hit = Object.keys(FLAGS).find((k) => key.includes(k));
  return hit ? FLAGS[hit] : "🗣️";
}
