import { ProviderIcon } from "@/components/ProviderIcon";
import { getProvider } from "@/lib/providers/registry";
import { hasAnything, type Comparison, type SharedThing } from "@/lib/compare/compare";

const list = (xs: SharedThing[], max = 3) => {
  const shown = xs.slice(0, max).map((x) => x.name);
  const more = xs.length - shown.length;
  return shown.join(", ") + (more > 0 ? ` +${more}` : "");
};
const when = (xs: SharedThing[]) => (xs.some((x) => x.today) ? "today" : "lately");

function tasteLabel(n: number) {
  if (n >= 80) return "Musical twins";
  if (n >= 55) return "Great match";
  if (n >= 30) return "Some overlap";
  return "Different tastes";
}

/** What you and a friend have in common, built only from activity they already share with you. */
export function InCommon({ c, name }: { c: Comparison; name: string }) {
  if (!hasAnything(c)) return null;
  const first = name.split(" ")[0];
  const rows: { icon: string; text: string }[] = [];
  if (c.games.length) rows.push({ icon: "🎮", text: `You both played ${list(c.games)} ${when(c.games)}` });
  if (c.tracks.length) rows.push({ icon: "lastfm", text: `You both listened to ${list(c.tracks)}` });
  else if (c.artists.length) rows.push({ icon: "lastfm", text: `You both listen to ${list(c.artists)}` });
  if (c.films.length) rows.push({ icon: "letterboxd", text: `You both watched ${list(c.films)}` });

  return (
    <section className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5">
      <h2 className="eyebrow">In common with {first}</h2>
      {c.taste !== null && (
        <div className="mt-3 flex items-center gap-4">
          <div
            role="img"
            aria-label={`${c.taste} percent music match`}
            className="grid size-16 shrink-0 place-items-center rounded-full"
            style={{ background: `conic-gradient(var(--brand) ${c.taste * 3.6}deg, var(--surface-2) 0)` }}
          >
            <div className="grid size-[3.4rem] place-items-center rounded-full bg-[var(--surface)] font-display text-lg font-extrabold">{c.taste}%</div>
          </div>
          <div className="leading-tight">
            <p className="font-semibold">{tasteLabel(c.taste)}</p>
            <p className="mt-0.5 text-sm text-[var(--muted)]">Music taste match{c.artists.length ? ` · ${list(c.artists, 2)}` : ""}</p>
          </div>
        </div>
      )}
      {rows.length > 0 && (
        <ul className={`${c.taste !== null ? "mt-4" : "mt-3"} flex flex-col gap-2`}>
          {rows.map((r) => (
            <li key={r.text} className="flex items-center gap-2.5 text-sm">
              {r.icon.length < 4 ? <span aria-hidden className="grid size-5 shrink-0 place-items-center text-base leading-none">{r.icon}</span> : <ProviderIcon source={r.icon} className="size-5 shrink-0" />}
              <span className="min-w-0">{r.text}</span>
            </li>
          ))}
        </ul>
      )}
      {c.chess.length > 0 && (
        <ul className={`${rows.length || c.taste !== null ? "mt-4" : "mt-3"} grid gap-2`}>
          {c.chess.map((h) => {
            const lead = h.mine === h.theirs ? null : h.mine > h.theirs;
            return (
              <li key={h.source + h.mode} className="flex items-center gap-2.5 rounded-2xl bg-[var(--surface-2)] px-3 py-2 text-sm">
                <ProviderIcon source={h.source} className="size-5 shrink-0" />
                <span className="text-[var(--muted)]">{getProvider(h.source)?.name} {h.mode}</span>
                <span className="ml-auto tabular-nums">
                  <b className={lead ? "" : "font-medium text-[var(--muted)]"}>You {h.mine}</b>
                  <span className="mx-1.5 text-[var(--muted)]">vs</span>
                  <b className={lead === false ? "" : "font-medium text-[var(--muted)]"}>{first} {h.theirs}</b>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
