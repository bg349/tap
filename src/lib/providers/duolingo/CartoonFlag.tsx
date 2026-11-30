import type { ReactNode } from "react";

// Original round, glossy cartoon flags (drawn for Tap; not Duolingo's artwork). 64x64 canvas, clipped to a circle.
const H = (...c: string[]) => c.map((f, i) => <rect key={i} x="0" y={(64 / c.length) * i} width="64" height={64 / c.length + 0.5} fill={f} />);
const V = (...c: string[]) => c.map((f, i) => <rect key={i} x={(64 / c.length) * i} y="0" width={64 / c.length + 0.5} height="64" fill={f} />);
const star = (cx: number, cy: number, r: number, fill: string, rot = -90) => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = ((rot + i * 36) * Math.PI) / 180, rr = i % 2 ? r * 0.4 : r;
    return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
  });
  return <polygon points={pts.join(" ")} fill={fill} />;
};
const cross = (x: number, w: number, c: string, bg?: string, bw = 0) => (
  <>
    {bg && <><rect x="0" y={32 - w / 2 - bw} width="64" height={w + bw * 2} fill={bg} /><rect x={x - w / 2 - bw} y="0" width={w + bw * 2} height="64" fill={bg} /></>}
    <rect x="0" y={32 - w / 2} width="64" height={w} fill={c} /><rect x={x - w / 2} y="0" width={w} height="64" fill={c} />
  </>
);

const FLAGS: Record<string, ReactNode> = {
  es: <>{<rect width="64" height="64" fill="#c60b1e" />}<rect y="16" width="64" height="32" fill="#ffc400" /><rect x="14" y="26" width="9" height="13" rx="2.5" fill="#d9822b" /><rect x="14" y="26" width="9" height="5" rx="2" fill="#c60b1e" /></>,
  fr: V("#1f4fbf", "#fff", "#e1283c"),
  de: H("#222", "#e1283c", "#ffc800"),
  it: V("#1fa24a", "#fff", "#e1283c"),
  br: <><rect width="64" height="64" fill="#1faa4b" /><polygon points="32,9 58,32 32,55 6,32" fill="#ffd400" /><circle cx="32" cy="32" r="12" fill="#2a4aa8" /><path d="M21 30q11-4 22 3" stroke="#fff" strokeWidth="2.5" fill="none" /></>,
  gb: <><rect width="64" height="64" fill="#26408b" /><path d="M0 0L64 64M64 0L0 64" stroke="#fff" strokeWidth="12" /><path d="M0 0L64 64M64 0L0 64" stroke="#d6213c" strokeWidth="4" />{cross(32, 16, "#d6213c", "#fff", 5)}</>,
  jp: <><rect width="64" height="64" fill="#fff" /><circle cx="32" cy="32" r="14" fill="#e60c35" /></>,
  kr: <><rect width="64" height="64" fill="#fff" /><path d="M18 32a14 14 0 0 1 28 0z" fill="#e1283c" /><path d="M18 32a14 14 0 0 0 28 0z" fill="#2a4a9a" /><g stroke="#222" strokeWidth="3"><path d="M5 12l8-5M8 17l8-5M51 52l8-5M48 47l8-5M51 12l8 5M48 17l8 5M5 47l8 5M8 42l8 5" /></g></>,
  cn: <><rect width="64" height="64" fill="#e11d2e" />{star(17, 19, 11, "#ffde00")}{star(34, 8, 3.5, "#ffde00", -60)}{star(40, 16, 3.5, "#ffde00", -30)}{star(40, 26, 3.5, "#ffde00", 0)}{star(34, 33, 3.5, "#ffde00", 30)}</>,
  ru: H("#fff", "#2a4aa8", "#e1283c"),
  sa: <><rect width="64" height="64" fill="#1b9a4a" /><rect x="14" y="22" width="36" height="5" rx="2.5" fill="#fff" /><rect x="14" y="40" width="36" height="3" rx="1.5" fill="#fff" /></>,
  in: <>{H("#ff9933", "#fff", "#138808")}<circle cx="32" cy="32" r="7" fill="none" stroke="#1c2f8f" strokeWidth="2" /><circle cx="32" cy="32" r="1.6" fill="#1c2f8f" /></>,
  tr: <><rect width="64" height="64" fill="#e30a17" /><circle cx="26" cy="32" r="13" fill="#fff" /><circle cx="30" cy="32" r="10.5" fill="#e30a17" />{star(40, 32, 7, "#fff", 0)}</>,
  nl: H("#ae1c28", "#fff", "#21468b"),
  se: <><rect width="64" height="64" fill="#1e63b5" />{cross(24, 11, "#ffcd00")}</>,
  no: <><rect width="64" height="64" fill="#ba0c2f" />{cross(24, 14, "#00205b", "#fff", 5)}</>,
  dk: <><rect width="64" height="64" fill="#c8102e" />{cross(24, 9, "#fff")}</>,
  fi: <><rect width="64" height="64" fill="#fff" />{cross(24, 13, "#003580")}</>,
  pl: H("#fff", "#dc143c"),
  gr: <>{[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => <rect key={i} x="0" y={(64 / 9) * i} width="64" height={64 / 9 + 0.3} fill={i % 2 ? "#fff" : "#0d5eaf"} />)}<rect width="29" height="36" fill="#0d5eaf" /><rect x="0" y="14" width="29" height="8" fill="#fff" /><rect x="10.5" y="0" width="8" height="36" fill="#fff" /></>,
  il: <><rect width="64" height="64" fill="#fff" /><rect y="8" width="64" height="7" fill="#0038b8" /><rect y="49" width="64" height="7" fill="#0038b8" /><g fill="none" stroke="#0038b8" strokeWidth="2.5"><polygon points="32,20 41,36 23,36" /><polygon points="32,44 41,28 23,28" /></g></>,
  vn: <><rect width="64" height="64" fill="#da251d" />{star(32, 33, 18, "#ffde00")}</>,
  ua: H("#0057b8", "#ffd700"),
  cz: <>{H("#fff", "#d7141a")}<polygon points="0,0 34,32 0,64" fill="#11457e" /></>,
  ro: V("#002b7f", "#fcd116", "#ce1126"),
  hu: H("#ce2939", "#fff", "#477050"),
  id: H("#ff0a2a", "#fff"),
  ie: V("#169b62", "#fff", "#ff883e"),
  sct: <><rect width="64" height="64" fill="#0a5cc4" /><path d="M0 0L64 64M64 0L0 64" stroke="#fff" strokeWidth="10" /></>,
  wls: <>{H("#fff", "#00a050")}<path d="M16 38c4-12 10-18 18-16l8-6-2 10 8 4-10 2c-2 8-8 14-22 8z" fill="#d6213c" /></>,
  ke: <>{H("#111", "#fff", "#bb0000", "#fff", "#006b3f")}<ellipse cx="32" cy="32" rx="7" ry="15" fill="#bb0000" /><rect x="31" y="14" width="2" height="36" fill="#111" /></>,
  ht: H("#00209f", "#d21034"),
  eo: <><rect width="64" height="64" fill="#1ea34a" /><rect width="26" height="26" fill="#fff" />{star(13, 13, 10, "#1ea34a")}</>,
};
// Kenya's stripes need black/white/red/white/green; override with a hand-built set.
FLAGS.ke = <>{H("#111", "#bb0000", "#006b3f")}<ellipse cx="32" cy="32" rx="8" ry="16" fill="#bb0000" stroke="#fff" strokeWidth="2" /></>;

const CODE: Record<string, string> = {
  spanish: "es", french: "fr", german: "de", italian: "it", portuguese: "br", english: "gb", japanese: "jp", korean: "kr",
  chinese: "cn", mandarin: "cn", russian: "ru", arabic: "sa", hindi: "in", turkish: "tr", dutch: "nl", swedish: "se",
  norwegian: "no", danish: "dk", polish: "pl", greek: "gr", hebrew: "il", vietnamese: "vn", ukrainian: "ua", czech: "cz",
  romanian: "ro", hungarian: "hu", indonesian: "id", finnish: "fi", irish: "ie", scottish: "sct", welsh: "wls",
  swahili: "ke", haitian: "ht", esperanto: "eo",
};

export function hasCartoonFlag(language?: string | null): boolean {
  const key = (language ?? "").toLowerCase();
  return !!key && (!!CODE[key] || Object.keys(CODE).some((k) => key.includes(k)));
}

/** Round glossy cartoon flag for a Duolingo course name. Renders null for unknown languages. */
export function CartoonFlag({ language, size = 60, className = "" }: { language?: string | null; size?: number; className?: string }) {
  const key = (language ?? "").toLowerCase();
  const code = CODE[key] ?? CODE[Object.keys(CODE).find((k) => key.includes(k)) ?? ""];
  if (!code) return null;
  const id = `cf-${code}`;
  return (
    <svg role="img" aria-label={`${language} flag`} viewBox="0 0 64 64" width={size} height={size} className={`shrink-0 drop-shadow-md ${className}`}>
      <defs>
        <clipPath id={`${id}-c`}><circle cx="32" cy="32" r="29" /></clipPath>
        <radialGradient id={`${id}-g`} cx="35%" cy="25%" r="80%"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".28" /></radialGradient>
      </defs>
      <circle cx="32" cy="32" r="31" fill="#fff" opacity=".95" />
      <g clipPath={`url(#${id}-c)`}>{FLAGS[code]}<circle cx="32" cy="32" r="29" fill={`url(#${id}-g)`} /><ellipse cx="25" cy="15" rx="15" ry="7" fill="#fff" opacity=".28" transform="rotate(-18 25 15)" /></g>
      <circle cx="32" cy="32" r="29" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth="1.5" />
    </svg>
  );
}
