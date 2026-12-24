"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A sideways-scrolling row that fades out at whichever edge has more to scroll to,
 * so a half-cut chip reads as "swipe for more" instead of a layout slip.
 * Pass the row's own layout classes in `className`.
 */
export function FadeScroll({ className = "", children }: { className?: string; children: React.ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const update = () => {
      const left = node.scrollLeft > 4;
      const right = node.scrollLeft + node.clientWidth < node.scrollWidth - 4;
      setEdge((e) => (e.left === left && e.right === right ? e : { left, right }));
    };
    update();
    node.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(node);
    return () => { node.removeEventListener("scroll", update); ro.disconnect(); };
  }, []);

  const mask = `linear-gradient(to right, ${edge.left ? "transparent, #000 32px" : "#000, #000 0"}, ${edge.right ? "#000 calc(100% - 40px), transparent" : "#000 100%, #000"})`;
  return (
    <div ref={el} className={className} style={{ WebkitMaskImage: mask, maskImage: mask }}>
      {children}
    </div>
  );
}
