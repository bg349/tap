"use client";
import Link from "next/link";
import { useState } from "react";
import type { Story } from "@/lib/feed/stories";
import dynamic from "next/dynamic";

// Only needed once someone opens a story, so keep it out of the first-load bundle.
const StoryViewer = dynamic(() => import("./StoryViewer").then((m) => m.StoryViewer), { ssr: false });


export type ArchiveDay = { day: string; count: number; story: Story | null };

const WD = ["S", "M", "T", "W", "T", "F", "S"];

/** Calendar grid of past days; days with a TapCap are tappable and reopen it as a story. */
export function TapcapArchive({ days, me }: { days: ArchiveDay[]; me?: { name: string; handle: string } }) {
  const [open, setOpen] = useState<Story | null>(null);
  if (!days.length) return null;
  const max = Math.max(1, ...days.map((d) => d.count));
  // Pad so the first day lands in the right weekday column.
  const lead = new Date(`${days[0].day}T00:00:00Z`).getUTCDay();
  const cells: (ArchiveDay | null)[] = [...Array(lead).fill(null), ...days];
  return (
    <>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {WD.map((w, i) => <div key={i} className="text-[10px] font-medium text-[var(--muted)]">{w}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const n = Number(d.day.slice(8));
          const base = "relative flex aspect-square flex-col items-center justify-center rounded-xl text-xs";
          if (!d.story) return <div key={i} className={`${base} bg-[var(--surface-2)] text-[var(--muted)] opacity-50`}>{n}</div>;
          const a = 0.35 + 0.65 * (d.count / max);
          if (me) {
            // Your own days open the full card page (Save/share PNG); friends' days replay as a story.
            return (
              <Link key={i} href={`/tapcap?day=${d.day}`} aria-label={`Open your TapCap for ${d.story.label?.replace(/^TapCap (No\. \d+ )?· /, "")}, ${d.count} taps`}
                className={`${base} font-semibold text-[var(--brand-ink)] transition-transform active:scale-95`} style={{ background: "var(--brand)", opacity: a }}>
                {n}
              </Link>
            );
          }
          return (
            <button key={i} type="button" onClick={() => setOpen(d.story)} aria-label={`Open TapCap for ${d.story.label?.replace(/^TapCap (No\. \d+ )?· /, "")}, ${d.count} taps`}
              className={`${base} font-semibold text-[var(--brand-ink)] transition-transform active:scale-95`} style={{ background: "var(--brand)", opacity: a }}>
              {n}
            </button>
          );
        })}
      </div>
      {open && <StoryViewer stories={[open]} start={0} me={me} onSeen={() => {}} onClose={() => setOpen(null)} />}
    </>
  );
}
