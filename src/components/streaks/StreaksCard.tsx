import type { Streak } from "@/lib/feed/streaks";
import { milestoneFor } from "@/lib/feed/streaks";
import { Flame } from "./Flame";
import { getProvider } from "@/lib/providers/registry";
import { ProviderIcon } from "@/components/ProviderIcon";

function Dots({ week, color }: { week: boolean[]; color?: string }) {
  return (
    <div className="mt-2 flex gap-1" aria-hidden>
      {week.map((on, i) => (
        <span key={i} className={`h-1.5 flex-1 rounded-full ${on ? "" : "bg-[var(--border)]"}`} style={on ? { background: color ?? "var(--brand)" } : undefined} />
      ))}
    </div>
  );
}

export function StreaksCard({ overall, apps, isMe = false }: { overall: Streak; apps: Streak[]; isMe?: boolean }) {
  if (!overall.longest) return null;
  const mile = milestoneFor(overall.current);
  const alive = overall.current > 0;
  return (
    <section className="streak-ui mt-8">
      <h2 className="eyebrow">Streaks</h2>
      <div className="rise mt-3 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
        <div className="flex items-center gap-4">
          <div className={`grid size-14 place-items-center rounded-2xl ${alive ? "bg-[color-mix(in_srgb,var(--brand)_14%,transparent)]" : "bg-[var(--surface-2)]"} ${mile ? "streak-burst" : ""}`}>
            <Flame size={30} lit={overall.activeToday || alive} />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-3xl font-extrabold tracking-tight">
              {overall.current}
              <span className="ml-1 text-base font-semibold text-[var(--muted)]">day{overall.current === 1 ? "" : "s"}</span>
            </div>
            <div className="text-sm text-[var(--muted)]">
              {mile ? `🎉 ${mile}-day milestone · best ${overall.longest}` : alive ? `${overall.activeToday ? "Tap streak · on fire today" : "Tap streak · going strong"} · best ${overall.longest}` : `${isMe ? "Welcome back · your next tap starts a new one" : "Between streaks"} · best ${overall.longest}`}
            </div>
          </div>
        </div>
        <Dots week={overall.week} />
        {apps.length > 0 && (
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {apps.map((a) => {
              const accent = (a.source && getProvider(a.source)?.accent) || "var(--brand)";
              const name = (a.source && getProvider(a.source)?.name) || a.label;
              return (
                <li key={a.key} className="relative overflow-hidden rounded-2xl bg-[var(--surface-2)] p-3">
                  <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: accent, opacity: a.current > 0 ? 1 : 0.35 }} />
                  <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
                    <span className="truncate">{a.source && <ProviderIcon source={a.source} className="size-4" />} {name}</span>
                    {a.current > 0 && <Flame size={14} lit={a.activeToday} />}
                  </div>
                  <div className="mt-1 text-xl font-bold tracking-tight">
                    {a.current}
                    <span className="ml-0.5 text-xs font-medium text-[var(--muted)]">d</span>
                  </div>
                  <div className="text-[11px] text-[var(--muted)]">best {a.longest}</div>
                  <Dots week={a.week} color={accent} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
