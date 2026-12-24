import Link from "next/link";
import { VersionLabel } from "@/components/WhatsNew";

export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-xl px-4 pb-24 text-xs md:pb-8 text-[var(--muted)]">
      <nav className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--border)] pt-4" aria-label="Legal">
        <Link href="/help" className="hit underline-offset-4 hover:underline">
          Help
        </Link>
        <Link href="/privacy" className="hit underline-offset-4 hover:underline">
          Privacy
        </Link>
        <Link href="/terms" className="hit underline-offset-4 hover:underline">
          Terms
        </Link>
        <VersionLabel />
      </nav>
    </footer>
  );
}
