import { useId } from "react";
import Link from "next/link";
import { Icon } from "@/components/shell/Icon";

export function PageHead({ icon, title, sub, children }: { icon: string; title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mt-6">
      <div className="page-head">
        <span className="tile"><Icon name={icon} className="size-6" /></span>
        <h1>{title}</h1>
        {children && <div className="ml-auto">{children}</div>}
      </div>
      {sub && <div className="page-sub">{sub}</div>}
    </div>
  );
}

export function LogoMark({ className = "size-8" }: { className?: string }) {
  // Each mark needs its own gradient id: the page draws several, and one inside a display:none
  // container (the desktop sidebar on a phone) would otherwise make every other mark lose its fill.
  const gid = `tapg${useId().replace(/\W/g, "")}`;
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffa03c" /><stop offset="0.6" stopColor="#ff5a36" /><stop offset="1" stopColor="#ff3d7f" /></linearGradient></defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gid})`} />
      <circle cx="32" cy="32" r="7" fill="#fff" />
      <circle cx="32" cy="32" r="15" fill="none" stroke="#fff" strokeWidth="4" opacity=".8" />
      <circle cx="32" cy="32" r="23" fill="none" stroke="#fff" strokeWidth="3" opacity=".4" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" aria-label="Tap home" className="hit inline-flex items-center gap-2.5 font-display font-extrabold tracking-tight">
      <LogoMark />
      <span className="text-2xl lowercase">tap</span>
    </Link>
  );
}
