"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { card } from "@/components/ui";
import { PageHead } from "@/components/Logo";

import type { Story } from "@/lib/feed/stories";
import { cardDataFromStory, drawTapcapCard, saveTapcapCard } from "@/lib/tapcap/card";
import dynamic from "next/dynamic";
import { TapcapCountdown } from "./TapcapCountdown";
import { DayRecord, MiniDial } from "./DayRecord";
import type { DayShape, Usual } from "@/lib/tapcap/shape";

// Only needed once someone opens a story, so keep it out of the first-load bundle.
const StoryViewer = dynamic(() => import("@/components/stories/StoryViewer").then((m) => m.StoryViewer), { ssr: false });

export type TapcapDay = { day: string; count: number; story: Story; shape: DayShape; usual: Usual | null };

function pretty(day: string, today: string) {
  if (day === today) return "Today";
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** The last seven days as small bars: how many taps each day had. Quiet days are just a dot; there is no wording about them. */
function WeekStrip({ days, today, pendingToday }: { days: TapcapDay[]; today: string; pendingToday: boolean }) {
  const cells = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    return { key, initial: d.toLocaleDateString("en-US", { weekday: "narrow", timeZone: "UTC" }), name: d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }), n: days.find((x) => x.day === key)?.count ?? 0, isToday: key === today };
  });
  const max = Math.max(1, ...cells.map((c) => c.n));
  return (
    <ul className="mt-4 flex items-end justify-between gap-2" aria-label="Taps in the last 7 days">
      {cells.map((c) => (
        <li key={c.key} className="flex flex-1 flex-col items-center gap-1" aria-label={c.isToday && pendingToday ? `${c.name}: opens at 8 PM` : `${c.name}: ${c.n} ${c.n === 1 ? "tap" : "taps"}`}>
          <div className="flex h-12 w-full items-end justify-center">
            {c.isToday && pendingToday
              ? <div className="h-3 w-3/5 rounded-full border border-dashed border-[var(--brand)]" />
              : <div className="w-3/5 rounded-full bg-[var(--brand)]" style={{ height: c.n ? `${Math.max(14, (c.n / max) * 100)}%` : 6, opacity: c.n ? 1 : 0.25 }} />}
          </div>
          <span className={`text-[11px] ${c.isToday ? "font-semibold text-[var(--fg)]" : "text-[var(--muted)]"}`} aria-hidden>{c.initial}</span>
        </li>
      ))}
    </ul>
  );
}

/** Your own TapCap as a page: the full daily card, Save/Share PNG, replay as a story, and past days. */
export function TapcapView({ days, today, initial, me, lockedUntil = null, quietToday = false }: { days: TapcapDay[]; today: string; initial: string | null; me: { name: string; handle: string }; lockedUntil?: number | null; quietToday?: boolean }) {
  const [sel, setSel] = useState(initial);
  const [img, setImg] = useState<string | null>(null);
  const [state, setState] = useState<null | "busy" | "done">(null);
  const [replay, setReplay] = useState(false);
  const cur = days.find((d) => d.day === sel) ?? null;
  // Before 8 PM the page still has something to look at: the most recent finished TapCap.
  const shown = cur ?? (lockedUntil ? days[0] ?? null : null);

  useEffect(() => {
    const cur = shown;
    if (!cur) return;
    let live = true;
    (async () => {
      try { await document.fonts?.ready; } catch {}
      if (!live) return;
      try { setImg(drawTapcapCard(cardDataFromStory(cur.story, me, cur.day)).toDataURL("image/png")); } catch { setImg(null); }
    })();
    return () => { live = false; };
  }, [shown, me]);

  const pastChips = (
    <section className={`${card} mt-8`}>
      <div className="eyebrow mb-3">Past TapCaps</div>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {lockedUntil && <button type="button" onClick={() => setSel(null)} aria-pressed={!cur}
          className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-[11px] font-medium transition-colors ${!cur ? "border-transparent bg-[var(--brand)] text-[var(--brand-ink)]" : "border-[var(--border)] text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--fg)]"}`}>
          <span className="grid h-11 place-items-center text-lg font-extrabold" aria-hidden>8 PM</span>Today
        </button>}
        {days.map((d) => (
          <button key={d.day} type="button" onClick={() => setSel(d.day)} aria-pressed={d.day === sel} aria-label={`${d.story.tapcapNo ? `No. ${d.story.tapcapNo}, ` : ""}${pretty(d.day, today)}, ${d.count} ${d.count === 1 ? "tap" : "taps"}`}
            className={`flex flex-col items-center gap-0.5 rounded-xl border px-1 py-2 text-[11px] font-medium transition-colors ${d.day === sel ? "border-transparent bg-[var(--brand)] text-[var(--brand-ink)]" : "border-[var(--border)] text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--fg)]"}`}>
            <MiniDial shape={d.shape} active={d.day === sel} />
            <span className={`text-sm font-extrabold leading-none ${d.day === sel ? "" : "text-[var(--fg)]"}`}>{d.story.tapcapNo ? `No. ${d.story.tapcapNo}` : pretty(d.day, today)}</span>
            {d.story.tapcapNo ? <span>{pretty(d.day, today)}</span> : null}
          </button>
        ))}
      </div>
      <Link href={`/u/${me.handle}/tapcaps`} className="mt-3 inline-block text-xs text-[var(--muted)] underline-offset-4 hover:underline">Calendar view →</Link>
    </section>
  );

  // Before 8 PM today's TapCap stays closed: show the countdown, the week so far, and the latest finished TapCap.
  if (!cur && lockedUntil) {
    return (
      <>
        <PageHead icon="tapcap" title="Your TapCap" />
        <TapcapCountdown unlockAt={lockedUntil} />
        {days.length > 0 && (
          <section className={`${card} mt-6`}>
            <div className="eyebrow">Your week</div>
            <WeekStrip days={days} today={today} pendingToday />
          </section>
        )}
        {shown && (
          <section className={`${card} mt-6 flex flex-wrap items-center gap-4`}>
            <div className="w-24 shrink-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)]" style={{ aspectRatio: "9 / 16" }}>
              {img
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={img} alt={`Your latest TapCap, ${pretty(shown.day, today)}`} className="h-full w-full object-cover" />
                : <div className="h-full w-full animate-pulse" />}
            </div>
            <div className="min-w-[9rem] flex-1">
              <div className="eyebrow">Latest TapCap</div>
              <p className="mt-1 text-sm font-semibold">{shown.story.tapcapNo ? `No. ${shown.story.tapcapNo} · ` : ""}{pretty(shown.day, today)}</p>
              <p className="text-xs text-[var(--muted)]">{shown.count} {shown.count === 1 ? "tap" : "taps"}{shown.story.note ? ` · ${shown.story.note.text}` : ""}</p>
              <button type="button" onClick={() => setSel(shown.day)} className="hit mt-2 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-medium hover:border-[var(--brand)]">Open</button>
            </div>
          </section>
        )}
        {days.length > 1 && pastChips}
      </>
    );
  }

  if (!cur) {
    return (
      <>
        <PageHead icon="tapcap" title="Your TapCap" />
        <section className={`${card} rise mt-6 text-center`}>
          <h2 className="card-title">No TapCap yet</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Each evening Tap wraps up your day in a little recap. Link an app, go enjoy it, and your first one will be waiting.</p>
          <Link href="/account" className="mt-4 inline-flex h-11 items-center rounded-full bg-[var(--brand)] px-6 text-sm font-semibold text-[var(--brand-ink)]">Link an app</Link>
        </section>
      </>
    );
  }

  const s = cur.story;
  return (
    <>
      <div>
        <PageHead icon="tapcap" title="Your TapCap" sub={<>
          {s.tapcapNo ? `No. ${s.tapcapNo} · ` : ""}{pretty(cur.day, today)} · {cur.count} {cur.count === 1 ? "tap" : "taps"}{s.note ? ` · ${s.note.text}` : ""}
          {s.milestone ? ` · ${s.milestone.emoji} ${s.milestone.label}` : ""}
        </>} />
        {quietToday && cur.day === days[0]?.day && (
          <p className="mt-2 text-xs text-[var(--muted)]">Nothing synced from today yet, so this is your latest. Anything you do before midnight still makes today&apos;s TapCap.</p>
        )}
      </div>

      <section className="rise mt-5 flex flex-col items-center gap-4">
        <div className="w-full max-w-[320px] overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface-2)] shadow-lg" style={{ aspectRatio: "9 / 16" }}>
          {img
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={img} alt={`Your TapCap for ${pretty(cur.day, today)}`} className="h-full w-full object-cover" />
            : <div className="h-full w-full animate-pulse" />}
        </div>
        <div className="flex w-full max-w-[320px] flex-col gap-2">
          <button type="button" disabled={state === "busy"} onClick={async () => {
            setState("busy");
            const r = await saveTapcapCard(cardDataFromStory(s, me, cur.day));
            if (r === "failed") { setState(null); return; }
            setState("done"); setTimeout(() => setState(null), 1800);
          }} className="h-11 rounded-full bg-[var(--brand)] text-sm font-semibold text-[var(--brand-ink)] disabled:opacity-60">
            {state === "busy" ? "Making…" : state === "done" ? "Saved ✓" : "Save or share PNG"}
          </button>
          <button type="button" onClick={() => setReplay(true)} className="h-11 rounded-full border border-[var(--border)] text-sm font-medium hover:border-[var(--brand)]">▶ Replay as story</button>
        </div>
      </section>

      <DayRecord day={cur.day} shape={cur.shape} usual={cur.usual} />

      {days.length > 1 && (
        <section className={`${card} mt-8`}>
          <div className="eyebrow">Your week</div>
          <WeekStrip days={days} today={today} pendingToday={false} />
        </section>
      )}
      {(days.length > 1 || lockedUntil) && pastChips}
      {replay && <StoryViewer stories={[s]} start={0} me={me} onSeen={() => {}} onClose={() => setReplay(false)} />}
    </>
  );
}
