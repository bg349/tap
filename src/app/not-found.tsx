import Link from "next/link";
import { Logo } from "@/components/Logo";

export const metadata = { title: "Not found · Tap" };

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <Logo />
      <div className="text-6xl font-semibold tracking-tight text-[var(--brand-text)]">404</div>
      <h1 className="text-xl font-semibold">We couldn&apos;t find that</h1>
      <p className="text-[var(--muted)]">That page or profile may have moved, or the link has a typo. Let&apos;s get you back.</p>
      <Link href="/" className="mt-2 inline-flex h-11 items-center rounded-full bg-[var(--brand)] px-6 font-semibold text-[var(--brand-ink)]">Back to Tap</Link>
    </main>
  );
}
