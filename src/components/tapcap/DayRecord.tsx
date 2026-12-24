"use client";
import { useEffect, useRef } from "react";
import { card } from "@/components/ui";
import { COLORS } from "@/lib/tapcap/card";
import { hourWord, upBy, type DayShape, type Usual } from "@/lib/tapcap/shape";

const colorOf = (key: string) => COLORS[key] ?? "#ff6a1a";
const polar = (cx: number, cy: number, r: number, hour: number): [number, number] => {
  const a = (hour / 24) * 2 * Math.PI;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
};
const f = (n: number) => n.toFixed(1);

/** Small 24-hour picture of a day: one bar per hour, midnight at the top. Used as the archive tile. */
export function MiniDial({ shape, size = 44, active = false }: { shape: DayShape; size?: number; active?: boolean }) {
  const max = Math.max(1, ...shape.hours);
  return (
    <svg viewBox="0 0 44 44" width={size} height={size} aria-hidden>
      {shape.hours.map((n, h) => {
        if (!n) return null;
        const [x1, y1] = polar(22, 22, 9, h + 0.5), [x2, y2] = polar(22, 22, 9 + 3 + (n / max) * 10, h + 0.5);
        return <line key={h} x1={f(x1)} y1={f(y1)} x2={f(x2)} y2={f(y2)} stroke={active ? "currentColor" : colorOf(shape.lead[h])} strokeWidth={2.4} strokeLinecap="round" />;
      })}
    </svg>
  );
}

/** The day as a clock: bars for taps per hour in the app's colour, white-ish ticks for the person's usual day. */
function Dial({ shape, usual }: { shape: DayShape; usual: Usual | null }) {
  const cx = 170, cy = 170, r0 = 64;
  const max = Math.max(4, ...shape.hours, ...(usual?.hours ?? []));
  const len = (n: number) => r0 + 8 + (n / max) * 88;
  return (
    <svg viewBox="0 0 340 340" className="mx-auto block w-full max-w-[340px]" role="img"
      aria-label={`Taps by hour. ${shape.first ? `First at ${shape.first}, last at ${shape.last}.` : ""}${shape.peak !== null ? ` Busiest hour ${hourWord(shape.peak)}.` : ""}`}>
      {Array.from({ length: 24 }, (_, h) => {
        const [x1, y1] = polar(cx, cy, r0 - 10, h + 0.5), [x2, y2] = polar(cx, cy, r0 - 5, h + 0.5);
        return <line key={h} x1={f(x1)} y1={f(y1)} x2={f(x2)} y2={f(y2)} stroke="var(--border)" strokeWidth={2} strokeLinecap="round" />;
      })}
      {([[0, "12A"], [6, "6A"], [12, "12P"], [18, "6P"]] as const).map(([h, t]) => {
        const [x, y] = polar(cx, cy, r0 + 100, h);
        return <text key={t} x={f(x)} y={f(y + 4)} textAnchor="middle" fontSize="11" fill="var(--muted)" style={{ fontFamily: "var(--font-mono, ui-monospace, monospace)" }}>{t}</text>;
      })}
      {shape.hours.map((n, h) => {
        if (!n) return null;
        const [x1, y1] = polar(cx, cy, r0, h + 0.5), [x2, y2] = polar(cx, cy, len(n), h + 0.5);
        return <line key={h} className="dial-bar" style={{ animationDelay: `${h * 40}ms` }} pathLength={1} x1={f(x1)} y1={f(y1)} x2={f(x2)} y2={f(y2)} stroke={colorOf(shape.lead[h])} strokeWidth={12} strokeLinecap="round" />;
      })}
      {usual?.hours.map((n, h) => {
        if (n <= 0) return null;
        const [x, y] = polar(cx, cy, len(n), h + 0.5);
        const a = ((h + 0.5) / 24) * 360, dx = Math.cos((a * Math.PI) / 180) * 8, dy = Math.sin((a * Math.PI) / 180) * 8;
        return <line key={h} x1={f(x - dx)} y1={f(y - dy)} x2={f(x + dx)} y2={f(y + dy)} stroke="var(--fg)" strokeWidth={2} />;
      })}
    </svg>
  );
}

/** What the day looked like, in the person's own numbers: shape, first/last/peak, and each app against their usual. Own data only. */
export function DayRecord({ day, shape, usual }: { day: string; shape: DayShape; usual: Usual | null }) {
  // The dial draws itself the first time a day is opened, then stays still.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current, key = `tap_tapcap_drawn_${day}`;
    if (!el) return;
    el.classList.remove("dial-draw");
    try { if (!localStorage.getItem(key)) { void el.getBoundingClientRect(); el.classList.add("dial-draw"); localStorage.setItem(key, "1"); } } catch {}
  }, [day]);
  if (shape.total < 1) return null;
  const up = usual ? upBy(shape.total, usual.total) : null;
  const rows = shape.apps.slice(0, 5);
  const seen = new Set<string>();
  const legend = shape.lead.filter((k) => k && !seen.has(k) && seen.add(k)).map((k) => shape.apps.find((a) => a.key === k)).filter((a): a is NonNullable<typeof a> => !!a);
  return (
    <section className={`${card} mt-8`} aria-label="The shape of your day">
      <div className="eyebrow">The shape of your day</div>
      <div ref={box} className="relative mt-2">
        <Dial shape={shape} usual={usual} />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <b className="text-5xl font-extrabold leading-none tracking-tight">{shape.total}</b>
          <span className="mt-1 text-[11px] uppercase tracking-widest text-[var(--muted)]">{shape.total === 1 ? "tap" : "taps"}</span>
          {up !== null && usual && <span className="mt-1 text-xs font-semibold text-[var(--brand)]">+{up}% vs usual {usual.weekday}</span>}
        </div>
      </div>
      <ul className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-[var(--muted)]" aria-label="Colours">
        {legend.map((a) => <li key={a.key} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: colorOf(a.key) }} aria-hidden />{a.label}</li>)}
        {usual && <li className="inline-flex items-center gap-1.5"><span className="h-0.5 w-2.5 bg-[var(--fg)]" aria-hidden />usual {usual.weekday}</li>}
      </ul>

      <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
        {([["First tap", shape.first], ["Last tap", shape.last], ["Busiest hour", shape.peak !== null ? hourWord(shape.peak) : null]] as const).map(([k, v]) => v && (
          <div key={k} className="rounded-xl bg-[var(--surface-2)] px-2 py-3">
            <dt className="text-[10px] uppercase tracking-widest text-[var(--muted)]">{k}</dt>
            <dd className="mt-1 text-sm font-bold">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="eyebrow mt-6">Against your usual {usual?.weekday ?? "day"}</div>
      {usual ? (
        <ul className="mt-3 space-y-3">
          {rows.map((a) => {
            const u = usual.apps[a.key] ?? 0, max = Math.max(a.n, u, 1) * 1.15;
            return (
              <li key={a.key} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 text-xs">
                <span className="truncate font-medium">{a.label}</span>
                <div className="relative h-2.5 rounded-full bg-[var(--surface-2)]" role="img" aria-label={`${a.label}: ${a.n} today, usual ${u}`}>
                  <i className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(a.n / max) * 100}%`, background: colorOf(a.key) }} />
                  {u > 0 && <u className="absolute -inset-y-1 w-0.5 bg-[var(--fg)] no-underline" style={{ left: `${(u / max) * 100}%` }} />}
                </div>
                <span className="tabular-nums text-[var(--muted)]"><b className="text-[var(--fg)]">{a.n}</b>{u > 0 ? ` · usual ${Math.round(u)}` : ""}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-[var(--muted)]">Your usual day shows up here after a few weeks of TapCaps. Until then, today stands on its own.</p>
      )}
    </section>
  );
}
