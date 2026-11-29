"use client";

import Link from "next/link";
import type { ReactNode } from "react";

const STEP_KEY = "tap_welcome_step";

/** Leaves the tour for another page, remembering to resume at the next step when the person comes back. */
export function TourLink({ href, next, className, children }: { href: string; next: number; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={className} onClick={() => { try { sessionStorage.setItem(STEP_KEY, String(next)); } catch {} }}>
      {children}
    </Link>
  );
}
