import { useId } from "react";

/** Small animated flame. Lit when the streak is alive today, dim when it only survives till tonight. */
export function Flame({ size = 16, lit = true }: { size?: number; lit?: boolean }) {
  const gid = `tapflame${useId().replace(/\W/g, "")}`; // unique per flame so a hidden copy can't blank the others
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={lit ? "flame" : "opacity-50"}>
      <path d="M12 2c.6 3.2-1.4 4.6-3 6.7C7.4 10.7 6 12.6 6 15.2 6 18.9 8.7 22 12 22s6-3.1 6-6.8c0-2.2-1-3.9-2.2-5.2-.3 1.3-1 2.2-2 2.7.5-3.3-.3-7.6-1.8-10.7Z" fill={`url(#${gid})`} />
      <defs>
        <linearGradient id={gid} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ff3d2e" />
          <stop offset="1" stopColor="#ffb02e" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Compact "🔥 12" chip for feed rows. */
export function StreakChip({ days, lit = true }: { days: number; lit?: boolean }) {
  if (days < 2) return null;
  return (
    <span title={`${days}-day streak`} className="streak-ui inline-flex items-center gap-0.5 rounded-full bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--brand-text)]">
      <Flame size={12} lit={lit} />
      {days}
    </span>
  );
}
