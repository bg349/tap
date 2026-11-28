/** Tiny orange bar chart; bars grow in with the shared tap-bar animation. */
export function Bars({ values, labels, height = 64 }: { values: number[]; labels?: string[]; height?: number }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex items-end gap-[3px]" style={{ height }} role="img" aria-label="Activity trend">
      {values.map((v, i) => (
        <div
          key={i}
          title={labels ? `${labels[i]}: ${v}` : String(v)}
          className="min-w-[3px] flex-1 origin-bottom rounded-t-sm bg-[var(--brand)]"
          style={{ height: `${Math.max(v ? 8 : 3, (v / max) * 100)}%`, opacity: v ? 1 : 0.2, animation: `tap-bar 0.5s cubic-bezier(0.2,0.8,0.3,1) ${i * 14}ms both` }}
        />
      ))}
    </div>
  );
}

/** Line for a rating over time. */
export function Line({ values, height = 56 }: { values: number[]; height?: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), span = Math.max(1, max - min);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${100 - ((v - min) / span) * 100}`).join(" ");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full" style={{ height }} role="img" aria-label="Rating trend">
      <polyline points={pts} fill="none" stroke="var(--brand)" strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
