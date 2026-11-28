import type { ReactNode } from "react";
import { ProviderIcon } from "@/components/ProviderIcon";
/** Tap's empty-state illustration: a glowing core inside slow ripples, with a few friends orbiting. */
export function EmptyArt({ glyph, dots = [<ProviderIcon key="c" source="chesscom" className="size-7" />, <ProviderIcon key="l" source="lastfm" className="size-7" />, <ProviderIcon key="b" source="letterboxd" className="size-7" />] }: { glyph: ReactNode; dots?: ReactNode[] }) {
  const pos = ["-left-1 top-2", "-right-2 top-8", "left-3 -bottom-2"];
  return (
    <div className="empty-art" aria-hidden>
      <span className="rings" style={{ inset: "18%" }}><i /><i /><i /></span>
      <span className="core">{glyph}</span>
      {dots.slice(0, 3).map((d, i) => (
        <span key={i} className={`dot float ${pos[i]}`} style={{ animationDelay: `${i * 0.8}s` }}>{d}</span>
      ))}
    </div>
  );
}
