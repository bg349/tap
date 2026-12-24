import type { LetterboxdData } from "./api";
import { stars } from "./events";

export function LetterboxdSection({ data }: { data: LetterboxdData }) {
  if (!data.films.length) return <p className="text-sm text-[var(--muted)]">No films logged lately.</p>;
  return (
    <ul className="divide-y divide-[var(--border)]">
      {data.films.slice(0, 8).map((f) => (
        <li key={f.id}>
          <a href={f.url} target="_blank" rel="noreferrer" className="block py-2.5">
            <span className="flex items-center justify-between gap-3">
              <span className="truncate font-medium">{f.title}{f.year ? <span className="text-[var(--muted)]"> {f.year}</span> : null}</span>
              {f.rating ? (
                <span className="shrink-0 text-sm tracking-wide text-[#00e054]" aria-label={`${f.rating} out of 5`}>{stars(f.rating)}</span>
              ) : null}
            </span>
            {f.review ? <p className="mt-1 line-clamp-3 text-sm italic text-[var(--fg)]/80">“{f.review}”</p> : null}
          </a>
        </li>
      ))}
    </ul>
  );
}
